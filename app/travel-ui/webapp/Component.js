sap.ui.define([
  "sap/ui/core/UIComponent",
  "sap/ui/model/odata/v4/ODataModel",
  "./model/Auth"
], function (UIComponent, ODataModel, Auth) {
  "use strict";

  return UIComponent.extend("berlin.travel.ui.Component", {
    metadata: { manifest: "json" },

    init: function () {
      UIComponent.prototype.init.apply(this, arguments);

      if (Auth.getSession()) {
        this.setServiceModel();
      }

      this.getRouter().initialize();
    },

    setServiceModel: function () {
      var session = Auth.getSession();
      if (!session) {
        return;
      }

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

    clearServiceModel: function () {
      var model = this.getModel("service");
      if (model) {
        model.destroy();
        this.setModel(null, "service");
      }
    }
  });
});
