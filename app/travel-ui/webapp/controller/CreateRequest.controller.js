sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/Auth"
], function (
    Controller,
    Filter,
    FilterOperator,
    MessageBox,
    MessageToast,
    Auth
) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.CreateRequest", {

        onInit: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Employee") {
                this.getOwnerComponent().getRouter().navTo("login", {}, true);
            }
        },

        onNavBack: function () {
            this.getOwnerComponent().getRouter().navTo("employeeDashboard");
        },

        _showError: function (message) {
            this.byId("formMessage").setText(message);
            this.byId("formMessage").setVisible(true);
        },

        onSubmit: async function () {
            var button = this.byId("submitButton");
            var message = this.byId("formMessage");

            message.setVisible(false);

            var origin = this.byId("originInput").getValue().trim();
            var destination = this.byId("destinationInput").getValue().trim();
            var purpose = this.byId("purposeInput").getValue().trim();
            var travelMode = this.byId("travelModeSelect").getSelectedKey();
            var startDate = this.byId("startDate").getValue();
            var endDate = this.byId("endDate").getValue();
            var costText = this.byId("estimatedCost").getValue().trim();
            var cost = Number(costText);

            if (!origin || !destination || !purpose ||
                !startDate || !endDate || !costText) {
                this._showError("Please complete all required fields.");
                return;
            }

            if (startDate > endDate) {
                this._showError("End date cannot be earlier than start date.");
                return;
            }

            if (!Number.isFinite(cost) || cost <= 0) {
                this._showError("Please enter a valid estimated cost greater than zero.");
                return;
            }

            var session = Auth.getSession();
            var model = this.getOwnerComponent().getModel("service");

            if (!session || !model) {
                this._showError("Your session has expired. Please log in again.");
                return;
            }

            button.setEnabled(false);
            button.setText("Submitting...");

            try {
                // Find the employee record belonging to the logged-in user.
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
                        $select: "ID,userName"
                    }
                );

                var employees;

                try {
                    employees = await employeeBinding.requestContexts(0, 1);

                    if (!employees.length) {
                        throw new Error("No employee profile was found for this account.");
                    }

                    // Read the employee record before destroying its binding.
                    var employee = employees[0].getObject();
                } finally {
                    employeeBinding.destroy();
                }

                var requestNumber = "TR-" + Date.now();

                var payload = {
                    requestNumber: requestNumber,
                    employee_ID: employee.ID,
                    origin: origin,
                    destination: destination,
                    purpose: purpose,
                    travelMode: travelMode,
                    startDate: startDate,
                    endDate: endDate,
                    estimatedCost: cost.toFixed(2),
                    currency: "EUR",
                    status: "SUBMITTED"
                };

                var requestBinding = model.bindList("/TravelRequests");
                var createdContext = requestBinding.create(payload);

                await createdContext.created();
                requestBinding.destroy();

                MessageBox.success(
                    "Your travel request has been submitted successfully.",
                    {
                        title: "Request Submitted",
                        onClose: function () {
                            this.getOwnerComponent()
                                .getRouter()
                                .navTo("requestList");
                        }.bind(this)
                    }
                );

            } catch (error) {
                console.error("Travel request submission failed:", error);

                this._showError(
                    error.message || "Unable to submit the request. Please try again."
                );
            } finally {
                button.setEnabled(true);
                button.setText("Submit Request");
            }
        }
    });
});
