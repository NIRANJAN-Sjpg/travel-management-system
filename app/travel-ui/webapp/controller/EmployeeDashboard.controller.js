sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "../model/Auth"
], function (Controller, Auth) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.EmployeeDashboard", {

        onInit: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Employee") {
                this.getOwnerComponent().getRouter().navTo("login", {}, true);
                return;
            }

            this.byId("employeeIdentity").setText(session.username);
            this.byId("employeeWelcome").setText("Welcome, " + session.username);
        },

        _navigate: function (route) {
            this.getOwnerComponent().getRouter().navTo(route);
        },

        onCreateRequest: function () {
            this._navigate("createRequest");
        },

        onMyRequests: function () {
            this._navigate("requestList");
        },

        onProfile: function () {
            this._navigate("profile");
        },

        onGuidelines: function () {
            this._navigate("guidelines");
        },

        onLogout: function () {
            Auth.logout();
            this.getOwnerComponent().clearServiceModel();
            this.getOwnerComponent().getRouter().navTo("login", {}, true);
        }
    });
});
