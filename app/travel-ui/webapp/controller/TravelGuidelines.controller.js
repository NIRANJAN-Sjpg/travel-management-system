sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "../model/Auth"
], function (Controller, Auth) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.TravelGuidelines", {

        onInit: function () {
            var session = Auth.getSession();

            if (!session || session.role !== "Employee") {
                this.getOwnerComponent().getRouter()
                    .navTo("login", {}, true);
                return;
            }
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
