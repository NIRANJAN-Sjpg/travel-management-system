package customer.berlin_travel.handlers;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.sap.cds.CdsData;
import com.sap.cds.Result;
import com.sap.cds.Row;
import com.sap.cds.ql.cqn.CqnAnalyzer;
import com.sap.cds.services.ErrorStatuses;
import com.sap.cds.services.ServiceException;
import com.sap.cds.services.cds.CdsCreateEventContext;
import com.sap.cds.services.cds.CdsDeleteEventContext;
import com.sap.cds.services.cds.CdsUpdateEventContext;
import com.sap.cds.services.handler.EventHandler;
import com.sap.cds.services.handler.annotations.Before;
import com.sap.cds.services.handler.annotations.ServiceName;
import com.sap.cds.services.persistence.PersistenceService;

import static com.sap.cds.ql.Select.from;

@Component
@ServiceName("EmployeeService")
public class TravelRequestHandler implements EventHandler {

    private static final String EMPLOYEES = "berlin.travel.Employees";
    private static final String TRAVEL_REQUESTS = "berlin.travel.TravelRequests";
    private static final Pattern REQUEST_NUMBER_PATTERN = Pattern.compile("^TR(\\d+)$");

    private final PersistenceService db;

    public TravelRequestHandler(PersistenceService db) {
        this.db = db;
    }

    @Before(event = "CREATE", entity = "EmployeeService.TravelRequests")
    public synchronized void beforeCreate(CdsCreateEventContext context, List<CdsData> requests) {
        String username = context.getUserInfo().getName();

        Optional<Row> employeeOpt = db.run(
            from(EMPLOYEES).where(e -> e.get("userName").eq(username))
        ).first();

        Object employeeId = employeeOpt.map(row -> row.get("ID")).orElse(null);

        int nextNumber = getNextRequestSequence();

        for (CdsData request : requests) {
            Object requestedStatus = request.get("status");

            if (requestedStatus != null
                    && !isAllowedDraftStatus(requestedStatus.toString())) {
                throw new ServiceException(ErrorStatuses.FORBIDDEN,
                    "Employees can create requests only as DRAFT or SUBMITTED.");
            }

            String employeeName = validateAndTrimEmployeeName(request.get("employeeName"));
            request.put("employeeName", employeeName);

            trimTextFields(request);

            String requestNumber = trimToNull(request.get("requestNumber"));
            if (requestNumber == null) {
                request.put("requestNumber", formatRequestNumber(nextNumber++));
            } else {
                request.put("requestNumber", requestNumber);
            }

            // Link employee_ID when the logged-in account has an Employees row.
            if (employeeId != null) {
                request.put("employee_ID", employeeId);
            }
        }
    }

    @Before(event = "UPDATE", entity = "EmployeeService.TravelRequests")
    public void beforeUpdate(CdsUpdateEventContext context, List<CdsData> requests) {
        String username = context.getUserInfo().getName();
        Object requestId = getRequestId(context.getCqn(), context.getModel());

        Row existing = loadRequest(requestId);

        verifyOwner(existing, username);
        verifyDraft(existing);

        Object employeeId = existing.get("employee_ID");

        for (CdsData request : requests) {
            Object suppliedEmployeeId = request.get("employee_ID");

            if (suppliedEmployeeId != null
                    && !sameId(suppliedEmployeeId, employeeId)) {
                throw new ServiceException(ErrorStatuses.FORBIDDEN,
                    "You cannot change the owner of a travel request.");
            }

            Object requestedStatus = request.get("status");

            if (requestedStatus != null
                    && !isAllowedDraftStatus(requestedStatus.toString())) {
                throw new ServiceException(ErrorStatuses.FORBIDDEN,
                    "Employees cannot approve or reject their own requests.");
            }

            if (request.containsKey("employeeName")) {
                String employeeName = validateAndTrimEmployeeName(request.get("employeeName"));
                request.put("employeeName", employeeName);
            }

            trimTextFields(request);

            if (employeeId != null) {
                request.put("employee_ID", employeeId);
            }
        }
    }

    @Before(event = "DELETE", entity = "EmployeeService.TravelRequests")
    public void beforeDelete(CdsDeleteEventContext context) {
        String username = context.getUserInfo().getName();
        Object requestId = getRequestId(context.getCqn(), context.getModel());

        Row existing = loadRequest(requestId);

        verifyOwner(existing, username);
        verifyDraft(existing);
    }

    private int getNextRequestSequence() {
        Result result = db.run(from(TRAVEL_REQUESTS).columns("requestNumber"));
        int max = 0;

        for (Row row : result) {
            String num = trimToNull(row.get("requestNumber"));
            if (num == null) {
                continue;
            }
            Matcher matcher = REQUEST_NUMBER_PATTERN.matcher(num);
            if (matcher.matches()) {
                try {
                    int value = Integer.parseInt(matcher.group(1));
                    if (value > max) {
                        max = value;
                    }
                } catch (NumberFormatException ignore) {
                    // Ignore numbers larger than Integer.MAX_VALUE.
                }
            }
        }

        return max + 1;
    }

    private String formatRequestNumber(int sequence) {
        return String.format("TR%03d", sequence);
    }

    private String validateAndTrimEmployeeName(Object value) {
        String employeeName = trimToNull(value);

        if (employeeName == null) {
            throw new ServiceException(ErrorStatuses.BAD_REQUEST,
                "Employee name is required.");
        }

        if (employeeName.length() > 100) {
            throw new ServiceException(ErrorStatuses.BAD_REQUEST,
                "Employee name cannot exceed 100 characters.");
        }

        return employeeName;
    }

    private void trimTextFields(CdsData request) {
        trimFieldIfPresent(request, "origin");
        trimFieldIfPresent(request, "destination");
        trimFieldIfPresent(request, "purpose");
    }

    private void trimFieldIfPresent(CdsData request, String fieldName) {
        if (!request.containsKey(fieldName)) {
            return;
        }
        Object raw = request.get(fieldName);
        if (raw != null) {
            request.put(fieldName, raw.toString().trim());
        }
    }

    private String trimToNull(Object value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.toString().trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Object getRequestId(
            com.sap.cds.ql.cqn.CqnStatement cqn,
            com.sap.cds.reflect.CdsModel model) {

        Map<String, Object> keys =
            CqnAnalyzer.create(model).analyze((com.sap.cds.ql.cqn.CqnFilterableStatement) cqn).targetKeys();

        Object requestId = keys.get("ID");

        if (requestId == null) {
            throw new ServiceException(ErrorStatuses.BAD_REQUEST,
                "A single travel request ID is required.");
        }

        return requestId;
    }

    private Row loadRequest(Object requestId) {
        Optional<Row> result = db.run(
            from(TRAVEL_REQUESTS).byId(requestId)
        ).first();

        return result.orElseThrow(() ->
            new ServiceException(ErrorStatuses.NOT_FOUND,
                "Travel request was not found.")
        );
    }

    private void verifyOwner(Row request, String username) {
        Object employeeId = request.get("employee_ID");

        if (employeeId == null) {
            throw new ServiceException(ErrorStatuses.FORBIDDEN,
                "This travel request has no employee owner.");
        }

        CdsData employee = db.run(
            from(EMPLOYEES).byId(employeeId)
        ).first().orElseThrow(() ->
            new ServiceException(ErrorStatuses.FORBIDDEN,
                "The employee linked to this request was not found.")
        );

        if (!username.equals(employee.get("userName"))) {
            throw new ServiceException(ErrorStatuses.FORBIDDEN,
                "You are not allowed to modify another employee's request.");
        }
    }

    private void verifyDraft(Row request) {
        String status = String.valueOf(request.get("status"));

        if (!"DRAFT".equals(status)) {
            throw new ServiceException(ErrorStatuses.FORBIDDEN,
                "Only DRAFT travel requests can be edited or deleted.");
        }
    }

    private boolean isAllowedDraftStatus(String status) {
        return "DRAFT".equals(status) || "SUBMITTED".equals(status);
    }

    private boolean sameId(Object first, Object second) {
        return first != null && second != null
            && first.toString().equals(second.toString());
    }
}
