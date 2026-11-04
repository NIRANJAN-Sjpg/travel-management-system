sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "../model/Auth"
], function (Controller, Auth) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.AdminDashboard", {

        onInit: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Admin") {
                this.getOwnerComponent().getRouter().navTo("login", {}, true);
                return;
            }

            this.byId("adminIdentity").setText(session.username);
            this.byId("adminWelcome").setText("Welcome, " + session.username);
        },

        _navigate: function (route) {
            this.getOwnerComponent().getRouter().navTo(route);
        },

        onRequestManagement: function () {
            this._navigate("allRequests");
        },

        onEmployees: function () {
            this._navigate("employeeList");
        },

        onLogout: function () {
            Auth.logout();
            this.getOwnerComponent().clearServiceModel();
            this.getOwnerComponent().getRouter().navTo("login", {}, true);
        }
    });
});
