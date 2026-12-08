sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/Dialog",
    "sap/m/VBox",
    "sap/m/Label",
    "sap/m/Text",
    "sap/m/TextArea",
    "sap/m/Button",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/RequestStatus"
], function (
    Controller,
    JSONModel,
    Dialog,
    VBox,
    Label,
    Text,
    TextArea,
    Button,
    MessageBox,
    MessageToast,
    RequestStatus
) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.AllRequests", {

        onInit: function () {
            this._allItems = [];
            this._decisionInProgress = false;
            this._skipNextRouteReload = false;

            var meta = RequestStatus.getFilterMeta("ALL", "Admin");
            this.getView().setModel(new JSONModel({
                items: [],
                loading: false,
                selectedStatus: meta.key,
                pageTitle: meta.title,
                pageSubtitle: meta.subtitle,
                noDataText: meta.noDataText,
                searchQuery: "",
                employeeNameQuery: ""
            }), "adminRequests");

            this.getOwnerComponent()
                .getRouter()
                .getRoute("allRequests")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (event) {
            if (this._skipNextRouteReload) {
                this._skipNextRouteReload = false;
                return;
            }

            var args = event.getParameter("arguments") || {};
            var query = args["?query"] || {};
            var status = RequestStatus.normalizeFilterKey(query.status);
            var meta = RequestStatus.getFilterMeta(status, "Admin");
            var model = this.getView().getModel("adminRequests");

            model.setProperty("/selectedStatus", meta.key);
            model.setProperty("/pageTitle", meta.title);
            model.setProperty("/pageSubtitle", meta.subtitle);
            model.setProperty("/noDataText", meta.noDataText);
            model.setProperty("/searchQuery", "");
            model.setProperty("/employeeNameQuery", "");

            this._loadRequests();
        },

        onRefresh: function () {
            this._loadRequests();
        },

        _formatDate: function (value) {
            if (!value) {
                return "";
            }

            var date = new Date(value + "T00:00:00");

            return isNaN(date.getTime())
                ? value
                : date.toLocaleDateString();
        },

        _loadRequests: async function () {
            var model = this.getOwnerComponent().getModel("service");
            var message = this.byId("adminRequestMessage");
            var requestsModel = this.getView().getModel("adminRequests");

            message.setVisible(false);
            requestsModel.setProperty("/loading", true);
            requestsModel.setProperty("/items", []);
            this._allItems = [];

            if (!model) {
                message.setText("Admin service is unavailable.");
                message.setVisible(true);
                requestsModel.setProperty("/loading", false);
                return;
            }

            try {
                var requestBinding = model.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    [],
                    {
                        $select:
                            "ID,requestNumber,employeeName,origin,destination," +
                            "purpose,travelMode,startDate,endDate," +
                            "estimatedCost,currency,status"
                    }
                );

                var requestContexts = await requestBinding.requestContexts(0, 500);

                this._allItems = requestContexts.map(function (context) {
                    var request = context.getObject();
                    var status = RequestStatus.normalizeStatus(request.status);
                    var cost = Number(request.estimatedCost || 0);

                    return {
                        ID: request.ID,
                        requestNumber: request.requestNumber || "—",
                        employeeName: request.employeeName || "Unknown",
                        origin: request.origin || "—",
                        destination: request.destination || "—",
                        purpose: request.purpose || "—",
                        travelMode: request.travelMode || "—",
                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),
                        costDisplay:
                            (request.currency || "EUR") +
                            " " +
                            cost.toFixed(2),
                        status: status,
                        statusState: RequestStatus.getStatusState(status)
                    };
                }.bind(this));

                requestBinding.destroy();

                this._allItems.sort(function (a, b) {
                    return a.requestNumber.localeCompare(b.requestNumber);
                });

                this._applyFilters();

            } catch (error) {
                console.error("Admin requests loading error:", error);

                message.setText(error.message || "Unable to load travel requests.");
                message.setVisible(true);
            } finally {
                requestsModel.setProperty("/loading", false);
            }
        },

        onSearchLiveChange: function (event) {
            var query = event.getParameter("newValue");
            if (query === undefined) {
                query = event.getSource().getValue();
            }

            this.getView().getModel("adminRequests")
                .setProperty("/searchQuery", (query || "").trim());

            this._applyFilters();
        },

        onEmployeeNameChange: function (event) {
            var query = event.getParameter("value");
            if (query === undefined) {
                query = event.getSource().getValue();
            }

            this.getView().getModel("adminRequests")
                .setProperty("/employeeNameQuery", (query || "").trim());

            this._applyFilters();
        },

        onStatusFilterChange: function (event) {
            var status = RequestStatus.normalizeFilterKey(
                event.getSource().getSelectedKey()
            );

            this._setStatusAndSyncUrl(status);
            this._applyFilters();
        },

        onApplyFilters: function () {
            this._applyFilters();
        },

        onClearFilters: function () {
            var model = this.getView().getModel("adminRequests");
            model.setProperty("/searchQuery", "");
            model.setProperty("/employeeNameQuery", "");
            this._setStatusAndSyncUrl("ALL");
            this._applyFilters();
        },

        _setStatusAndSyncUrl: function (statusKey) {
            var meta = RequestStatus.getFilterMeta(statusKey, "Admin");
            var model = this.getView().getModel("adminRequests");

            model.setProperty("/selectedStatus", meta.key);
            model.setProperty("/pageTitle", meta.title);
            model.setProperty("/pageSubtitle", meta.subtitle);
            model.setProperty("/noDataText", meta.noDataText);

            this._skipNextRouteReload = true;
            if (meta.key === "ALL") {
                this.getOwnerComponent().getRouter().navTo("allRequests", {}, true);
            } else {
                this.getOwnerComponent().getRouter().navTo("allRequests", {
                    "?query": { status: meta.key }
                }, true);
            }
        },

        _applyFilters: function () {
            var model = this.getView().getModel("adminRequests");
            var search = (model.getProperty("/searchQuery") || "").toLowerCase();
            var nameQuery = (model.getProperty("/employeeNameQuery") || "").toLowerCase();
            var status = model.getProperty("/selectedStatus");

            var filtered = this._allItems.filter(function (item) {
                var matchesSearch =
                    !search ||
                    item.requestNumber.toLowerCase().includes(search) ||
                    item.employeeName.toLowerCase().includes(search) ||
                    item.origin.toLowerCase().includes(search) ||
                    item.destination.toLowerCase().includes(search) ||
                    item.purpose.toLowerCase().includes(search);

                var matchesName =
                    !nameQuery ||
                    item.employeeName.toLowerCase().includes(nameQuery);

                var matchesStatus = RequestStatus.matchesFilter(item.status, status);

                return matchesSearch && matchesName && matchesStatus;
            });

            model.setProperty("/items", filtered);
        },

        onOpenRequest: function (event) {
            var context = event.getSource().getBindingContext("adminRequests");

            if (!context) {
                return;
            }

            var requestId = context.getProperty("ID");

            this.getOwnerComponent().getRouter().navTo("requestObject", {
                requestId: requestId
            });
        },

        onApproveRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminRequests")
                .getObject();

            if (item.status !== "SUBMITTED") {
                MessageToast.show("Only submitted requests can be approved.");
                return;
            }

            MessageBox.confirm(
                "Approve travel request " + item.requestNumber + "?",
                {
                    title: "Confirm Approval",
                    onClose: function (action) {
                        if (action === MessageBox.Action.OK) {
                            this._saveDecision(
                                item,
                                "APPROVED",
                                "Approved for business travel"
                            );
                        }
                    }.bind(this)
                }
            );
        },

        onRejectRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminRequests")
                .getObject();

            if (item.status !== "SUBMITTED") {
                MessageToast.show("Only submitted requests can be rejected.");
                return;
            }

            var reasonInput = new TextArea({
                width: "100%",
                rows: 4,
                maxLength: 1000,
                placeholder: "Enter the reason for rejection..."
            });

            var dialog = new Dialog({
                title: "Reject Travel Request",
                contentWidth: "28rem",
                content: [
                    new VBox({
                        class: "sapUiMediumMargin",
                        items: [
                            new Text({ text: "Request: " + item.requestNumber }),
                            new Label({ text: "Rejection reason", required: true }),
                            reasonInput
                        ]
                    })
                ],
                beginButton: new Button({
                    text: "Reject Request",
                    type: "Reject",
                    press: function () {
                        var reason = reasonInput.getValue().trim();

                        if (!reason) {
                            MessageToast.show("Please enter a rejection reason.");
                            return;
                        }

                        dialog.close();
                        dialog.destroy();

                        this._saveDecision(item, "REJECTED", reason);
                    }.bind(this)
                }),
                endButton: new Button({
                    text: "Cancel",
                    press: function () {
                        dialog.close();
                        dialog.destroy();
                    }
                })
            });

            this.getView().addDependent(dialog);
            dialog.open();
        },

        _saveDecision: async function (item, decision, comments) {
            var model = this.getOwnerComponent().getModel("service");

            if (!model) {
                MessageBox.error("Admin service is unavailable.");
                return;
            }

            if (this._decisionInProgress) {
                return;
            }

            if (item.status !== "SUBMITTED") {
                MessageBox.warning("This request has already been processed. Please refresh.");
                return;
            }

            this._decisionInProgress = true;
            this.getView().setBusy(true);

            try {
                var operation = model.bindContext("/decideTravelRequest(...)");

                operation.setParameter("requestID", item.ID);
                operation.setParameter("decision", decision);
                operation.setParameter("comments", comments || "");

                await operation.execute();

                MessageToast.show(
                    item.requestNumber + " has been " + decision.toLowerCase() + "."
                );

                await this._loadRequests();

            } catch (error) {
                console.error("Decision error:", error);
                MessageBox.error(error.message || "Unable to process the travel request.");
            } finally {
                this._decisionInProgress = false;
                this.getView().setBusy(false);
            }
        }
    });
});
