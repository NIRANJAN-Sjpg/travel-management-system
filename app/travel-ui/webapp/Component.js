sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/odata/v4/ODataModel",
    "./model/Auth"
], function (UIComponent, JSONModel, ODataModel, Auth) {
    "use strict";

    return UIComponent.extend("berlin.travel.ui.Component", {
        metadata: { manifest: "json" },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            var session = Auth.getSession();
            this.setModel(new JSONModel({
                role: session.role,
                activeSection: "home"
            }), "appModel");

            this.setServiceModel();
            this.getRouter().initialize();
        },

        setServiceModel: function () {
            var existing = this.getModel("service");
            if (existing) {
                existing.destroy();
            }

            var session = Auth.getSession();
            var serviceName = session.role === "Admin"
                ? "adminService"
                : "employeeService";

            var serviceUrl = this.getManifestEntry(
                "/sap.app/dataSources/" + serviceName + "/uri"
            );

            var model = new ODataModel({
                serviceUrl: serviceUrl,
                synchronizationMode: "None",
                operationMode: "Server",
                autoExpandSelect: true,
                groupId: "$direct",
                updateGroupId: "$direct",
                httpHeaders: {
                    Authorization: Auth.getAuthHeader()
                }
            });

            this.setModel(model, "service");
        },

        switchRole: function (role) {
            var session = Auth.setRole(role);
            var appModel = this.getModel("appModel");

            appModel.setProperty("/role", session.role);
            appModel.setProperty("/activeSection", "home");

            this.setServiceModel();

            var targetRoute = session.role === "Admin"
                ? "adminDashboard"
                : "employeeDashboard";

            this.getRouter().navTo(targetRoute, {}, true);
        }
    });
});
