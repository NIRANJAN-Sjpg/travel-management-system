
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/Dialog",
    "sap/m/VBox",
    "sap/m/Label",
    "sap/m/Text",
    "sap/m/TextArea",
    "sap/m/Button",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/Auth"
], function (
    Controller,
    JSONModel,
    Dialog,
    VBox,
    Label,
    Text,
    TextArea,
    Button,
    MessageBox,
    MessageToast,
    Auth
) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.AllRequests", {

        onInit: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Admin") {
                this.getOwnerComponent().getRouter()
                    .navTo("login", {}, true);
                return;
            }

            this._allItems = [];
            this._requestContexts = {};
            this._decisionInProgress = false;

            this.getView().setModel(new JSONModel({
                items: []
            }), "adminRequests");

            this._loadRequests();
        },

        onNavBack: function () {
            this.getOwnerComponent().getRouter()
                .navTo("adminDashboard");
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

        _loadRequests: async function () {
            var model = this.getOwnerComponent().getModel("service");
            var message = this.byId("adminRequestMessage");
            var requestsModel = this.getView().getModel("adminRequests");

            message.setVisible(false);
            requestsModel.setProperty("/items", []);

            this._allItems = [];
            this._requestContexts = {};

            if (!model) {
                message.setText(
                    "Admin service is unavailable. Please log in again."
                );
                message.setVisible(true);
                return;
            }

            try {
                var employeeBinding = model.bindList(
                    "/Employees",
                    undefined,
                    undefined,
                    [],
                    {
                        $select: "ID,employeeId,userName,firstName,lastName"
                    }
                );

                var employeeContexts =
                    await employeeBinding.requestContexts(0, 500);

                var employeeMap = {};

                employeeContexts.forEach(function (context) {
                    var employee = context.getObject();
                    employeeMap[employee.ID] = employee;
                });

                var requestBinding = model.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    [],
                    {
                        $select:
                            "ID,requestNumber,employee_ID,origin,destination," +
                            "purpose,travelMode,startDate,endDate," +
                            "estimatedCost,currency,status"
                    }
                );

                var requestContexts =
                    await requestBinding.requestContexts(0, 500);

                this._allItems = requestContexts.map(function (context) {
                    var request = context.getObject();

                    this._requestContexts[request.ID] = context;

                    var employee = employeeMap[request.employee_ID] || {};
                    var cost = Number(request.estimatedCost || 0);

                    return {
                        ID: request.ID,
                        requestNumber: request.requestNumber || "—",

                        employeeName: [
                            employee.firstName || "",
                            employee.lastName || ""
                        ].join(" ").trim() ||
                            employee.userName || "Unknown",

                        employeeId: employee.employeeId || "—",
                        origin: request.origin || "—",
                        destination: request.destination || "—",
                        purpose: request.purpose || "—",
                        travelMode: request.travelMode || "—",

                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),

                        costDisplay:
                            (request.currency || "EUR") +
                            " " +
                            cost.toFixed(2),

                        status: request.status || "DRAFT",
                        statusState: this._statusState(request.status)
                    };
                }.bind(this));

                this._allItems.sort(function (a, b) {
                    return a.requestNumber.localeCompare(b.requestNumber);
                });

                this._applyFilters();

            } catch (error) {
                console.error("Admin requests loading error:", error);

                message.setText(
                    error.message || "Unable to load travel requests."
                );
                message.setVisible(true);
            }
        },

        onSearch: function () {
            this._applyFilters();
        },

        onStatusFilterChange: function () {
            this._applyFilters();
        },

        _applyFilters: function () {
            var search = (
                this.byId("requestSearch").getValue() || ""
            ).toLowerCase();

            var status = this.byId("statusFilter").getSelectedKey();

            var filtered = this._allItems.filter(function (item) {
                var matchesSearch =
                    !search ||
                    item.requestNumber.toLowerCase().includes(search) ||
                    item.employeeName.toLowerCase().includes(search) ||
                    item.employeeId.toLowerCase().includes(search) ||
                    item.destination.toLowerCase().includes(search);

                var matchesStatus =
                    status === "ALL" || item.status === status;

                return matchesSearch && matchesStatus;
            });

            this.getView().getModel("adminRequests")
                .setProperty("/items", filtered);
        },

        onViewRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminRequests")
                .getObject();

            var dialog = new Dialog({
                title: "Travel Request Details",
                contentWidth: "32rem",

                content: [
                    new VBox({
                        class: "sapUiMediumMargin",
                        items: [
                            new Label({ text: "Request Number" }),
                            new Text({ text: item.requestNumber }),

                            new Label({ text: "Employee" }),
                            new Text({ text: item.employeeName }),

                            new Label({ text: "Employee ID" }),
                            new Text({ text: item.employeeId }),

                            new Label({ text: "Origin" }),
                            new Text({ text: item.origin }),

                            new Label({ text: "Destination" }),
                            new Text({ text: item.destination }),

                            new Label({ text: "Purpose" }),
                            new Text({ text: item.purpose }),

                            new Label({ text: "Travel Mode" }),
                            new Text({ text: item.travelMode }),

                            new Label({ text: "Travel Dates" }),
                            new Text({ text: item.travelDates }),

                            new Label({ text: "Estimated Cost" }),
                            new Text({ text: item.costDisplay }),

                            new Label({ text: "Status" }),
                            new Text({ text: item.status })
                        ]
                    })
                ],

                endButton: new Button({
                    text: "Close",
                    press: function () {
                        dialog.close();
                        dialog.destroy();
                    }
                })
            });

            this.getView().addDependent(dialog);
            dialog.open();
        },

        onApproveRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminRequests")
                .getObject();

            if (item.status !== "SUBMITTED") {
                MessageToast.show(
                    "Only submitted requests can be approved."
                );
                return;
            }

            MessageBox.confirm(
                "Approve travel request " + item.requestNumber + "?",
                {
                    title: "Confirm Approval",

                    onClose: function (action) {
                        if (action === MessageBox.Action.OK) {
                            this._saveDecision(
                                item,
                                "APPROVED",
                                "Approved for business travel"
                            );
                        }
                    }.bind(this)
                }
            );
        },

        onRejectRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminRequests")
                .getObject();

            if (item.status !== "SUBMITTED") {
                MessageToast.show(
                    "Only submitted requests can be rejected."
                );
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
                            new Text({
                                text: "Request: " + item.requestNumber
                            }),

                            new Label({
                                text: "Rejection reason",
                                required: true
                            }),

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
                            MessageToast.show(
                                "Please enter a rejection reason."
                            );
                            return;
                        }

                        dialog.close();
                        dialog.destroy();

                        this._saveDecision(item, "REJECTED", reason);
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

        // CAP Java backend handles all approval business logic.
        _saveDecision: async function (item, decision, comments) {
            var model = this.getOwnerComponent().getModel("service");

            if (!model) {
                MessageBox.error("Admin service is unavailable.");
                return;
            }

            if (this._decisionInProgress) {
                return;
            }

            if (item.status !== "SUBMITTED") {
                MessageBox.warning(
                    "This request has already been processed. Please refresh."
                );
                return;
            }

            this._decisionInProgress = true;
            this.getView().setBusy(true);

            try {
                var operation = model.bindContext(
                    "/decideTravelRequest(...)"
                );

                operation.setParameter("requestID", item.ID);
                operation.setParameter("decision", decision);
                operation.setParameter("comments", comments || "");

                await operation.execute();

                MessageToast.show(
                    item.requestNumber + " has been " +
                    decision.toLowerCase() + "."
                );

                await this._loadRequests();

            } catch (error) {
                console.error("Decision error:", error);

                var message = "Unable to process the travel request.";

                if (error.message) {
                    message = error.message;
                }

                MessageBox.error(message);

            } finally {
                this._decisionInProgress = false;
                this.getView().setBusy(false);
            }
        }

    });
});
