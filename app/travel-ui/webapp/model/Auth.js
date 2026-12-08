sap.ui.define([], function () {
    "use strict";

    var ROLE_KEY = "inflexionTravelRole";

    var ROLE_CREDENTIALS = {
        Employee: {
            username: "employee1",
            password: "emp123",
            role: "Employee"
        },
        Admin: {
            username: "admin1",
            password: "admin123",
            role: "Admin"
        }
    };

    return {
        setRole: function (role) {
            var validRole = ROLE_CREDENTIALS[role] ? role : "Employee";
            sessionStorage.setItem(ROLE_KEY, validRole);
            return ROLE_CREDENTIALS[validRole];
        },

        getRole: function () {
            var stored = sessionStorage.getItem(ROLE_KEY);
            return ROLE_CREDENTIALS[stored] ? stored : "Employee";
        },

        getSession: function () {
            return ROLE_CREDENTIALS[this.getRole()];
        },

        getAuthHeader: function () {
            var session = this.getSession();
            return "Basic " + btoa(session.username + ":" + session.password);
        }
    };
});
