sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/Sorter",
    "sap/m/Dialog",
    "sap/m/VBox",
    "sap/m/Label",
    "sap/m/Text",
    "sap/m/TextArea",
    "sap/m/Button",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/Auth",
    "../model/RequestStatus"
], function (
    Controller,
    History,
    JSONModel,
    Filter,
    FilterOperator,
    Sorter,
    Dialog,
    VBox,
    Label,
    Text,
    TextArea,
    Button,
    MessageBox,
    MessageToast,
    Auth,
    RequestStatus
) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.RequestObject", {

        onInit: function () {
            this._decisionInProgress = false;

            this.getView().setModel(new JSONModel({
                loading: true,
                isAdmin: false,
                canModify: false,
                backButtonText: "Back",
                headerTitle: "Travel Request",
                comments: []
            }), "requestObject");

            this.getOwnerComponent().getRouter()
                .getRoute("requestObject")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (event) {
            this._requestId = event.getParameter("arguments").requestId;
            this._loadRequest();
        },

        _loadRequest: async function () {
            var view = this.getView();
            var dataModel = view.getModel("requestObject");
            var service = this.getOwnerComponent().getModel("service");
            var session = Auth.getSession();

            dataModel.setProperty("/loading", true);

            if (!service) {
                MessageBox.error("Backend connection is unavailable.");
                dataModel.setProperty("/loading", false);
                return;
            }

            try {
                var isAdmin = session.role === "Admin";
                var employee = null;
                var filters = [new Filter("ID", FilterOperator.EQ, this._requestId)];

                if (!isAdmin) {
                    var employeeList = service.bindList(
                        "/Employees",
                        undefined,
                        undefined,
                        [new Filter("userName", FilterOperator.EQ, session.username)]
                    );

                    var employeeContexts = await employeeList.requestContexts(0, 1);

                    if (!employeeContexts.length) {
                        employeeList.destroy();
                        throw new Error("Employee profile was not found.");
                    }

                    employee = employeeContexts[0].getObject();
                    employeeList.destroy();
                    filters.push(new Filter("employee_ID", FilterOperator.EQ, employee.ID));
                }

                var requestList = service.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    filters
                );

                var requestContexts = await requestList.requestContexts(0, 1);

                if (!requestContexts.length) {
                    requestList.destroy();
                    throw new Error("Travel request not found or you do not have permission to view it.");
                }

                this._requestContext = requestContexts[0];

                var request = this._requestContext.getObject();
                var status = RequestStatus.normalizeStatus(request.status);

                var approvalList = service.bindList(
                    "/Approvals",
                    undefined,
                    [new Sorter("decisionDate", false)],
                    [new Filter("travelRequest_ID", FilterOperator.EQ, this._requestId)]
                );

                var approvalContexts = await approvalList.requestContexts(0, 100);

                var comments = approvalContexts.map(function (context) {
                    var approval = context.getObject();

                    return {
                        decision: approval.decision || "Comment",
                        comments: approval.comments || "No comments",
                        decidedBy: approval.createdBy || "Administrator",
                        decisionDateDisplay: this._formatDateTime(approval.decisionDate)
                    };
                }.bind(this));
                approvalList.destroy();

                var cost = Number(request.estimatedCost || 0);
                var currency = request.currency || "EUR";
                var fallbackName = employee
                    ? (employee.firstName + " " + employee.lastName).trim()
                    : "";
                var reqNo = request.requestNumber || "Travel Request";
                var startDisplay = this._formatDate(request.startDate);
                var endDisplay = this._formatDate(request.endDate);

                dataModel.setData({
                    loading: false,
                    ID: request.ID,
                    isAdmin: isAdmin,
                    requestNumber: reqNo,
                    headerTitle: reqNo + " – " + (request.origin || "") + " to " + (request.destination || ""),
                    status: status,
                    statusState: RequestStatus.getStatusState(status),
                    employeeName: request.employeeName || fallbackName || "Unknown",
                    origin: request.origin || "",
                    destination: request.destination || "",
                    purpose: request.purpose || "",
                    travelMode: request.travelMode || "—",
                    startDateDisplay: startDisplay,
                    endDateDisplay: endDisplay,
                    travelDatesDisplay: startDisplay + " – " + endDisplay,
                    createdAtDisplay: this._formatDateTime(request.createdAt) || "—",
                    estimatedCost: cost.toFixed(2),
                    currency: currency,
                    costDisplay: cost.toFixed(2) + " " + currency,
                    canModify: !isAdmin && status === "DRAFT",
                    backButtonText: isAdmin ? "Back to All Requests" : "Back to My Requests",
                    comments: comments
                });

            } catch (error) {
                console.error("Could not load travel request:", error);
                dataModel.setProperty("/loading", false);
                MessageBox.error(error.message || "Could not load the travel request.");
            }
        },

        _formatDate: function (value) {
            if (!value) {
                return "";
            }

            var date = value instanceof Date ? value : new Date(value + "T00:00:00");

            if (isNaN(date.getTime())) {
                return String(value);
            }

            return date.toLocaleDateString();
        },

        _formatDateTime: function (value) {
            if (!value) {
                return "";
            }

            var date = value instanceof Date ? value : new Date(value);

            if (isNaN(date.getTime())) {
                return String(value);
            }

            return date.toLocaleString();
        },

        onRefresh: function () {
            this._loadRequest();
        },

        onEdit: function () {
            var data = this.getView().getModel("requestObject").getData();

            if (!data.canModify) {
                MessageToast.show("Only draft requests can be edited.");
                return;
            }

            this.getOwnerComponent().getRouter().navTo("editRequest", {
                requestId: this._requestId
            });
        },

        onDelete: function () {
            var that = this;
            var data = this.getView().getModel("requestObject").getData();

            if (!data.canModify || !this._requestContext) {
                MessageToast.show("Only draft requests can be deleted.");
                return;
            }

            MessageBox.confirm(
                "Are you sure you want to delete this draft travel request?",
                {
                    title: "Delete Travel Request",
                    actions: [MessageBox.Action.DELETE, MessageBox.Action.CANCEL],
                    emphasizedAction: MessageBox.Action.DELETE,
                    onClose: async function (action) {
                        if (action !== MessageBox.Action.DELETE) {
                            return;
                        }

                        try {
                            await that._requestContext.delete("$direct");
                            MessageToast.show("Travel request deleted successfully.");
                            that.getOwnerComponent().getRouter().navTo("requestList");
                        } catch (error) {
                            console.error("Delete failed:", error);
                            MessageBox.error("Could not delete the request. " +
                                (error.message || ""));
                        }
                    }
                }
            );
        },

        onApprove: function () {
            var data = this.getView().getModel("requestObject").getData();

            if (data.status !== "SUBMITTED") {
                MessageToast.show("Only submitted requests can be approved.");
                return;
            }

            MessageBox.confirm(
                "Approve travel request " + data.requestNumber + "?",
                {
                    title: "Confirm Approval",
                    onClose: function (action) {
                        if (action === MessageBox.Action.OK) {
                            this._saveDecision("APPROVED", "Approved for business travel");
                        }
                    }.bind(this)
                }
            );
        },

        onReject: function () {
            var data = this.getView().getModel("requestObject").getData();

            if (data.status !== "SUBMITTED") {
                MessageToast.show("Only submitted requests can be rejected.");
                return;
            }

            var reasonInput = new TextArea({
                width: "100%",
                rows: 4,
                maxLength: 1000,
                placeholder: "Enter the reason for rejection..."
            });

            var dialog = new Dialog({
                title: "Reject Travel Request",
                contentWidth: "28rem",
                content: [
                    new VBox({
                        class: "sapUiMediumMargin",
                        items: [
                            new Text({ text: "Request: " + data.requestNumber }),
                            new Label({ text: "Rejection reason", required: true }),
                            reasonInput
                        ]
                    })
                ],
                beginButton: new Button({
                    text: "Reject Request",
                    type: "Reject",
                    press: function () {
                        var reason = reasonInput.getValue().trim();

                        if (!reason) {
                            MessageToast.show("Please enter a rejection reason.");
                            return;
                        }

                        dialog.close();
                        dialog.destroy();

                        this._saveDecision("REJECTED", reason);
                    }.bind(this)
                }),
                endButton: new Button({
                    text: "Cancel",
                    press: function () {
                        dialog.close();
                        dialog.destroy();
                    }
                })
            });

            this.getView().addDependent(dialog);
            dialog.open();
        },

        _saveDecision: async function (decision, comments) {
            var model = this.getOwnerComponent().getModel("service");
            var data = this.getView().getModel("requestObject").getData();

            if (!model || this._decisionInProgress) {
                return;
            }

            this._decisionInProgress = true;
            this.getView().setBusy(true);

            try {
                var operation = model.bindContext("/decideTravelRequest(...)");
                operation.setParameter("requestID", data.ID);
                operation.setParameter("decision", decision);
                operation.setParameter("comments", comments || "");

                await operation.execute();

                MessageToast.show(
                    data.requestNumber + " has been " + decision.toLowerCase() + "."
                );

                await this._loadRequest();
            } catch (error) {
                console.error("Decision error:", error);
                MessageBox.error(error.message || "Unable to process the travel request.");
            } finally {
                this._decisionInProgress = false;
                this.getView().setBusy(false);
            }
        },

        onNavBack: function () {
            var history = History.getInstance();
            var previousHash = history.getPreviousHash();

            if (previousHash !== undefined) {
                window.history.go(-1);
                return;
            }

            var session = Auth.getSession();
            var route = session && session.role === "Admin"
                ? "allRequests"
                : "requestList";

            this.getOwnerComponent().getRouter().navTo(route);
        }

    });
});
