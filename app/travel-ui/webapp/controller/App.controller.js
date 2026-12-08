sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/Menu",
    "sap/m/MenuItem"
], function (Controller, Menu, MenuItem) {
    "use strict";

    var EMPLOYEE_MENU = [
        { key: "createRequest", text: "Create Travel Request", icon: "sap-icon://add" },
        { key: "ALL", text: "My Travel Requests", icon: "sap-icon://list" },
        { key: "SUBMITTED", text: "Pending Requests", icon: "sap-icon://pending" },
        { key: "APPROVED", text: "Approved Requests", icon: "sap-icon://accept" }
    ];

    var ADMIN_MENU = [
        { key: "ALL", text: "All Travel Requests", icon: "sap-icon://documents" },
        { key: "SUBMITTED", text: "Pending Approval", icon: "sap-icon://pending" },
        { key: "APPROVED", text: "Approved Requests", icon: "sap-icon://accept" },
        { key: "REJECTED", text: "Rejected Requests", icon: "sap-icon://decline" }
    ];

    return Controller.extend("berlin.travel.ui.controller.App", {

        onInit: function () {
            var router = this.getOwnerComponent().getRouter();
            router.attachRouteMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (event) {
            var routeName = event.getParameter("name");
            var component = this.getOwnerComponent();
            var appModel = component.getModel("appModel");

            // Keep role synced if user lands directly on an admin route.
            if (routeName === "adminDashboard" || routeName === "allRequests") {
                if (appModel.getProperty("/role") !== "Admin") {
                    component.switchRole("Admin");
                    return;
                }
            }

            var isHome = routeName === "employeeDashboard" || routeName === "adminDashboard";
            appModel.setProperty("/activeSection", isHome ? "home" : "requests");

            var homeBtn = this.byId("navHomeBtn");
            var reqBtn = this.byId("navRequestsBtn");

            if (homeBtn) {
                homeBtn.toggleStyleClass("appNavBtnActive", isHome);
            }
            if (reqBtn) {
                reqBtn.toggleStyleClass("appNavBtnActive", !isHome);
            }
        },

        onRoleChange: function (event) {
            var selectedRole = event.getSource().getSelectedKey();

            if (this._requestsMenu) {
                this._requestsMenu.destroy();
                this._requestsMenu = null;
            }

            this.getOwnerComponent().switchRole(selectedRole);
        },

        onNavHome: function () {
            var role = this.getOwnerComponent().getModel("appModel").getProperty("/role");
            var route = role === "Admin" ? "adminDashboard" : "employeeDashboard";
            this.getOwnerComponent().getRouter().navTo(route);
        },

        onOpenRequestsMenu: function (event) {
            var button = event.getSource();
            var role = this.getOwnerComponent().getModel("appModel").getProperty("/role");
            var items = role === "Admin" ? ADMIN_MENU : EMPLOYEE_MENU;

            if (this._requestsMenu) {
                this._requestsMenu.destroy();
            }

            this._requestsMenu = new Menu({
                itemSelected: this._onMenuItemSelected.bind(this)
            });

            items.forEach(function (entry) {
                this._requestsMenu.addItem(new MenuItem({
                    key: entry.key,
                    text: entry.text,
                    icon: entry.icon
                }));
            }.bind(this));

            this.getView().addDependent(this._requestsMenu);
            this._requestsMenu.openBy(button);
        },

        _onMenuItemSelected: function (event) {
            var item = event.getParameter("item");
            var key = item ? item.getKey() : "";
            var router = this.getOwnerComponent().getRouter();
            var role = this.getOwnerComponent().getModel("appModel").getProperty("/role");

            if (role === "Admin") {
                if (key === "ALL") {
                    router.navTo("allRequests");
                } else {
                    router.navTo("allRequests", { "?query": { status: key } });
                }
                return;
            }

            if (key === "createRequest") {
                router.navTo("createRequest");
            } else if (key === "ALL") {
                router.navTo("requestList");
            } else {
                router.navTo("requestList", { "?query": { status: key } });
            }
        }
    });
});
