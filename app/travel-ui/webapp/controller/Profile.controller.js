sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox",
    "../model/Auth"
], function (
    Controller,
    JSONModel,
    Filter,
    FilterOperator,
    MessageBox,
    Auth
) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.Profile", {

        onInit: function () {
            this.getView().setModel(new JSONModel({
                employeeId: "",
                userName: "",
                firstName: "",
                lastName: "",
                email: "",
                department: "",
                designation: ""
            }), "profile");

            this._loadProfile();
        },

        _loadProfile: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Employee") {
                this.getOwnerComponent().getRouter()
                    .navTo("login", {}, true);
                return;
            }

            this.byId("profileIdentity").setText(session.username);

            var oModel = this.getOwnerComponent().getModel("service");

            if (!oModel) {
                this._showError("Employee service is not available. Please log in again.");
                return;
            }

            var oBinding = oModel.bindList(
                "/Employees",
                undefined,
                undefined,
                [
                    new Filter(
                        "userName",
                        FilterOperator.EQ,
                        session.username
                    )
                ]
            );

            oBinding.requestContexts(0, 1).then(function (aContexts) {
                if (!aContexts.length) {
                    this._showError("No employee profile found for " + session.username);
                    return;
                }

                var employee = aContexts[0].getObject();

                this.getView().getModel("profile").setData({
                    employeeId: employee.employeeId || "-",
                    userName: employee.userName || "-",
                    firstName: employee.firstName || "-",
                    lastName: employee.lastName || "-",
                    email: employee.email || "-",
                    department: employee.department || "-",
                    designation: employee.designation || "-"
                });

                var fullName = [
                    employee.firstName,
                    employee.lastName
                ].filter(Boolean).join(" ");

                this.byId("profileName").setText(fullName || session.username);

                this.byId("profileStatus").setText(
                    employee.isActive ? "Active Employee" : "Inactive Employee"
                );

                this.byId("profileStatus").setState(
                    employee.isActive ? "Success" : "Warning"
                );

            }.bind(this)).catch(function (error) {
                console.error("Profile loading error:", error);
                this._showError("Unable to load employee details. Please check the service.");
            }.bind(this)).finally(function () {
                oBinding.destroy();
            });
        },

        _showError: function (message) {
            this.byId("profileMessage").setText(message);
            this.byId("profileMessage").setVisible(true);
            this.byId("profileName").setText("Profile unavailable");
            this.byId("profileStatus").setText("Unable to load");
            this.byId("profileStatus").setState("Error");
        },

        onBack: function () {
            this.getOwnerComponent().getRouter()
                .navTo("employeeDashboard");
        },

        onLogout: function () {
            Auth.logout();
            this.getOwnerComponent().clearServiceModel();
            this.getOwnerComponent().getRouter()
                .navTo("login", {}, true);
        }
    });
});
