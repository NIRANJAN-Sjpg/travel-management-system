sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "../model/Auth"
], function (Controller, MessageToast, Auth) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.Login", {

        onInit: function () {
            var session = Auth.getSession();

            if (session) {
                this._navigateByRole(session.role);
            }
        },

        onLogin: function () {
            var username = this.byId("usernameInput").getValue().trim();
            var password = this.byId("passwordInput").getValue();
            var selectedRole = this.byId("roleSelect").getSelectedKey();
            var message = this.byId("loginMessage");

            message.setVisible(false);

            if (!username || !password) {
                this._showError("Please enter your username and password.");
                return;
            }

            var session = Auth.authenticate(username, password);

            if (!session) {
                this._showError("Invalid username or password.");
                return;
            }

            if (session.role !== selectedRole) {
                Auth.logout();
                this._showError("The selected role does not match this account.");
                return;
            }

            this.getOwnerComponent().setServiceModel();

            MessageToast.show("Welcome to Inflection Travel!");

            this._navigateByRole(session.role);
        },

        _navigateByRole: function (role) {
            var route = role === "Admin"
                ? "adminDashboard"
                : "employeeDashboard";

            this.getOwnerComponent()
                .getRouter()
                .navTo(route, {}, true);
        },

        _showError: function (text) {
            var message = this.byId("loginMessage");
            message.setText(text);
            message.setVisible(true);
        }

    });
});
