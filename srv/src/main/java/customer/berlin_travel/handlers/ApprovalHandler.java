package customer.berlin_travel.handlers;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.sap.cds.services.EventContext;
import com.sap.cds.services.ServiceException;
import com.sap.cds.services.ErrorStatuses;
import com.sap.cds.services.handler.EventHandler;
import com.sap.cds.services.handler.annotations.After;
import com.sap.cds.services.handler.annotations.Before;
import com.sap.cds.services.handler.annotations.On;
import com.sap.cds.services.handler.annotations.ServiceName;
import com.sap.cds.services.persistence.PersistenceService;

import static com.sap.cds.ql.Insert.into;
import static com.sap.cds.ql.Select.from;
import static com.sap.cds.ql.Update.entity;

@Component
@ServiceName("AdminService")
public class ApprovalHandler implements EventHandler {

    private static final Logger LOGGER =
            LoggerFactory.getLogger(ApprovalHandler.class);

    private final PersistenceService db;

    public ApprovalHandler(PersistenceService db) {
        this.db = db;
    }

    /*
     * BEFORE:
     * Validate action parameters before business processing.
     */
    @Before(event = "decideTravelRequest")
    public void validateDecision(EventContext context) {

        Object rawRequestID = context.get("requestID");
        Object rawDecision = context.get("decision");
        Object rawComments = context.get("comments");

        if (rawRequestID == null) {
            throw new ServiceException(
                    ErrorStatuses.BAD_REQUEST,
                    "Travel request ID is required."
            );
        }

        UUID requestID;

        try {
            requestID = rawRequestID instanceof UUID
                    ? (UUID) rawRequestID
                    : UUID.fromString(rawRequestID.toString());

        } catch (IllegalArgumentException exception) {
            throw new ServiceException(
                    ErrorStatuses.BAD_REQUEST,
                    "Invalid travel request ID."
            );
        }

        String decision = rawDecision == null
                ? ""
                : rawDecision.toString().trim().toUpperCase();

        String comments = rawComments == null
                ? ""
                : rawComments.toString().trim();

        if (!decision.equals("APPROVED")
                && !decision.equals("REJECTED")) {

            throw new ServiceException(
                    ErrorStatuses.BAD_REQUEST,
                    "Decision must be APPROVED or REJECTED."
            );
        }

        if (decision.equals("REJECTED") && comments.isBlank()) {
            throw new ServiceException(
                    ErrorStatuses.BAD_REQUEST,
                    "A rejection reason is required."
            );
        }

        if (comments.length() > 1000) {
            throw new ServiceException(
                    ErrorStatuses.BAD_REQUEST,
                    "Comments cannot exceed 1000 characters."
            );
        }

        // Store normalized values for the ON handler.
        context.put("requestID", requestID);
        context.put("decision", decision);
        context.put("comments", comments);
    }

    /*
     * ON:
     * Execute the complete approval/rejection operation.
     *
     * The conditional update prevents a second decision
     * from being applied to an already processed request.
     */
    @On(event = "decideTravelRequest")
    public String decideTravelRequest(EventContext context) {

        UUID requestID = (UUID) context.get("requestID");

        String decision = (String) context.get("decision");

        String comments = (String) context.get("comments");

        // Confirm that the travel request exists.
        var requestResult = db.run(
                from("berlin.travel.TravelRequests")
                        .columns("ID", "status")
                        .byId(requestID)
        );

        var request = requestResult.first().orElse(null);

        if (request == null) {
            throw new ServiceException(
                    ErrorStatuses.NOT_FOUND,
                    "Travel request was not found."
            );
        }

        String currentStatus = String.valueOf(request.get("status"));

        if (!"SUBMITTED".equalsIgnoreCase(currentStatus)) {
            throw new ServiceException(
                    ErrorStatuses.CONFLICT,
                    "Only submitted travel requests can be approved or rejected."
            );
        }

        // Update only if the request is still SUBMITTED.
        var updateResult = db.run(
                entity("berlin.travel.TravelRequests")
                        .data(Map.of("status", decision))
                        .where(row -> row.get("ID").eq(requestID)
                                .and(row.get("status").eq("SUBMITTED")))
        );

        if (updateResult.rowCount() != 1) {
            throw new ServiceException(
                    ErrorStatuses.CONFLICT,
                    "The request was already processed. Please refresh and try again."
            );
        }

        // Create the approval history record.
        Map<String, Object> approvalData = new HashMap<>();

        approvalData.put("travelRequest_ID", requestID);
        approvalData.put("decision", decision);
        approvalData.put("comments", comments);
        approvalData.put("decisionDate", Instant.now());

        db.run(
                into("berlin.travel.Approvals")
                        .entry(approvalData)
        );

        LOGGER.info(
                "Travel request {} processed with decision {}",
                requestID,
                decision
        );

        return "Travel request successfully " + decision.toLowerCase() + ".";
    }

    /*
     * AFTER:
     * Runs after successful action processing.
     * Currently records the completed action in the application log.
     */
    @After(event = "decideTravelRequest")
    public void afterDecision(EventContext context) {

        LOGGER.info(
                "Approval action completed for travel request {}",
                context.get("requestID")
        );
    }
}