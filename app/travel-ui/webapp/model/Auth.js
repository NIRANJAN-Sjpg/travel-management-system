sap.ui.define([], function () {
  "use strict";

  var SESSION_KEY = "berlinTravelSession";

  var USERS = {
    employee1: {
      password: "emp123",
      role: "Employee"
    },
    admin1: {
      password: "admin123",
      role: "Admin"
    }
  };

  return {
    authenticate: function (username, password) {
      var user = USERS[username];

      if (!user || user.password !== password) {
        return null;
      }

      var session = {
        username: username,
        password: password,
        role: user.role
      };

      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session;
    },

    getSession: function () {
      var value = sessionStorage.getItem(SESSION_KEY);

      if (!value) {
        return null;
      }

      try {
        return JSON.parse(value);
      } catch (error) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
    },

    getAuthHeader: function () {
      var session = this.getSession();

      return session
        ? "Basic " + btoa(session.username + ":" + session.password)
        : null;
    },

    logout: function () {
      sessionStorage.removeItem(SESSION_KEY);
    }
  };
});
