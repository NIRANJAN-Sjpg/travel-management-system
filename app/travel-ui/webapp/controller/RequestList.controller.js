sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/json/JSONModel",
    "../model/Auth"
], function (Controller, Filter, FilterOperator, JSONModel, Auth) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.RequestList", {

        onInit: function () {
            this.getView().setModel(
                new JSONModel({
                    items: [],
                    loading: false
                }),
                "requests"
            );

            var session = Auth.getSession();

            if (!session || session.role !== "Employee") {
                this.getOwnerComponent()
                    .getRouter()
                    .navTo("login", {}, true);
                return;
            }

            this._loadRequests();
        },

        onNavBack: function () {
            this.getOwnerComponent()
                .getRouter()
                .navTo("employeeDashboard");
        },

        onRefresh: function () {
            this._loadRequests();
        },

        _statusState: function (status) {
            switch ((status || "").toUpperCase()) {
                case "APPROVED":
                    return "Success";
                case "REJECTED":
                    return "Error";
                case "SUBMITTED":
                    return "Information";
                default:
                    return "Warning";
            }
        },

        _formatDate: function (value) {
            if (!value) {
                return "";
            }

            var date = new Date(value + "T00:00:00");

            return isNaN(date.getTime())
                ? value
                : date.toLocaleDateString();
        },

        _formatDateTime: function (value) {
            if (!value) {
                return "Not available";
            }

            var date = new Date(value);

            return isNaN(date.getTime())
                ? value
                : date.toLocaleString();
        },

        _loadRequests: async function () {
            var session = Auth.getSession();
            var model = this.getOwnerComponent().getModel("service");
            var message = this.byId("requestMessage");
            var requestsModel = this.getView().getModel("requests");

            if (message) {
                message.setVisible(false);
            }

            requestsModel.setProperty("/loading", true);
            requestsModel.setProperty("/items", []);

            if (!session || !model) {
                if (message) {
                    message.setText(
                        "Your session has expired. Please log in again."
                    );
                    message.setVisible(true);
                }

                requestsModel.setProperty("/loading", false);
                return;
            }

            try {
                // 1. Find the logged-in employee.
                var employeeBinding = model.bindList(
                    "/Employees",
                    undefined,
                    undefined,
                    [
                        new Filter(
                            "userName",
                            FilterOperator.EQ,
                            session.username
                        )
                    ],
                    {
                        $select: "ID,userName,firstName,lastName"
                    }
                );

                var employeeContexts =
                    await employeeBinding.requestContexts(0, 1);

                if (!employeeContexts.length) {
                    throw new Error("Employee profile not found.");
                }

                var employee = employeeContexts[0].getObject();

                // 2. Load only this employee's travel requests.
                var requestBinding = model.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    [
                        new Filter(
                            "employee_ID",
                            FilterOperator.EQ,
                            employee.ID
                        )
                    ],
                    {
                        $select:
                            "ID,requestNumber,employee_ID,origin,destination," +
                            "startDate,endDate,estimatedCost,currency,status,createdAt"
                    }
                );

                var requestContexts =
                    await requestBinding.requestContexts(0, 100);

                var requests = requestContexts.map(function (context) {
                    return context.getObject();
                });

                requests.sort(function (a, b) {
                    return (b.createdAt || "").localeCompare(
                        a.createdAt || ""
                    );
                });

                // 3. Load approval records.
                // EmployeeService restricts these records on the backend.
                var approvalBinding = model.bindList(
                    "/Approvals",
                    undefined,
                    undefined,
                    undefined,
                    {
                        $select:
                            "ID,travelRequest_ID,decision,comments,decisionDate"
                    }
                );

                var approvalContexts =
                    await approvalBinding.requestContexts(0, 500);

                var approvals = approvalContexts.map(function (context) {
                    return context.getObject();
                });

                // 4. Find the latest approval for each travel request.
                var approvalMap = {};

                approvals.sort(function (a, b) {
                    return (a.decisionDate || "").localeCompare(
                        b.decisionDate || ""
                    );
                });

                approvals.forEach(function (approval) {
                    approvalMap[approval.travelRequest_ID] = approval;
                });

                // 5. Prepare the Employee dashboard data.
                var items = requests.map(function (request) {
                    var latestApproval = approvalMap[request.ID] || null;

                    var status = request.status || "DRAFT";
                    var cost = Number(request.estimatedCost || 0);

                    return {
                        ID: request.ID,

                        requestNumber:
                            request.requestNumber || "—",

                        origin:
                            request.origin || "",

                        destination:
                            request.destination || "",

                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),

                        costDisplay:
                            (request.currency || "EUR") +
                            " " +
                            cost.toFixed(2),

                        status: status,

                        statusState:
                            this._statusState(status),

                        approvalDecision:
                            latestApproval
                                ? latestApproval.decision
                                : "No decision yet",

                        approvalState:
                            latestApproval
                                ? this._statusState(
                                    latestApproval.decision
                                )
                                : "None",

                        approvalDate:
                            latestApproval
                                ? this._formatDateTime(
                                    latestApproval.decisionDate
                                )
                                : "Not available",

                        adminComments:
                            latestApproval && latestApproval.comments
                                ? latestApproval.comments
                                : "No admin comments yet."
                    };
                }.bind(this));

                requestsModel.setProperty("/items", items);

            } catch (error) {
                console.error(
                    "My Travel Requests loading error:",
                    error
                );

                if (message) {
                    message.setText(
                        error.message ||
                        "Unable to load your travel requests."
                    );
                    message.setVisible(true);
                }

            } finally {
                requestsModel.setProperty("/loading", false);
            }
        }
    });
});