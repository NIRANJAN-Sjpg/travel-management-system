sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/json/JSONModel",
    "../model/Auth",
    "../model/RequestStatus"
], function (Controller, Filter, FilterOperator, JSONModel, Auth, RequestStatus) {
    "use strict";

    return Controller.extend("berlin.travel.ui.controller.RequestList", {

        onInit: function () {
            this._skipNextRouteReload = false;

            var meta = RequestStatus.getFilterMeta("ALL", "Employee");
            this.getView().setModel(
                new JSONModel({
                    items: [],
                    allItems: [],
                    loading: false,
                    selectedStatus: meta.key,
                    pageTitle: meta.title,
                    pageSubtitle: meta.subtitle,
                    noDataText: meta.noDataText,
                    searchQuery: "",
                    employeeNameQuery: ""
                }),
                "requests"
            );

            this.getOwnerComponent()
                .getRouter()
                .getRoute("requestList")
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
            var meta = RequestStatus.getFilterMeta(status, "Employee");
            var model = this.getView().getModel("requests");

            model.setProperty("/selectedStatus", meta.key);
            model.setProperty("/pageTitle", meta.title);
            model.setProperty("/pageSubtitle", meta.subtitle);
            model.setProperty("/noDataText", meta.noDataText);
            model.setProperty("/searchQuery", "");
            model.setProperty("/employeeNameQuery", "");

            this._loadRequests();
        },

        onCreateRequest: function () {
            this.getOwnerComponent().getRouter().navTo("createRequest");
        },

        onRefresh: function () {
            this._loadRequests();
        },

        onOpenRequest: function (event) {
            var context = event.getSource().getBindingContext("requests");

            if (!context) {
                return;
            }

            var requestId = context.getProperty("ID");

            this.getOwnerComponent()
                .getRouter()
                .navTo("requestObject", {
                    requestId: requestId
                });
        },

        onStatusFilterChange: function (event) {
            var selectedStatus = RequestStatus.normalizeFilterKey(
                event.getSource().getSelectedKey()
            );

            this._setStatusAndSyncUrl(selectedStatus);
            this._applyFilters();
        },

        onSearchLiveChange: function (event) {
            var query = event.getParameter("newValue");
            if (query === undefined) {
                query = event.getSource().getValue();
            }

            this.getView().getModel("requests")
                .setProperty("/searchQuery", (query || "").trim());

            this._applyFilters();
        },

        onEmployeeNameChange: function (event) {
            var query = event.getParameter("value");
            if (query === undefined) {
                query = event.getSource().getValue();
            }

            this.getView().getModel("requests")
                .setProperty("/employeeNameQuery", (query || "").trim());

            this._applyFilters();
        },

        onApplyFilters: function () {
            this._applyFilters();
        },

        onClearFilters: function () {
            var model = this.getView().getModel("requests");

            model.setProperty("/searchQuery", "");
            model.setProperty("/employeeNameQuery", "");
            this._setStatusAndSyncUrl("ALL");
            this._applyFilters();
        },

        _setStatusAndSyncUrl: function (statusKey) {
            var meta = RequestStatus.getFilterMeta(statusKey, "Employee");
            var model = this.getView().getModel("requests");

            model.setProperty("/selectedStatus", meta.key);
            model.setProperty("/pageTitle", meta.title);
            model.setProperty("/pageSubtitle", meta.subtitle);
            model.setProperty("/noDataText", meta.noDataText);

            this._skipNextRouteReload = true;
            if (meta.key === "ALL") {
                this.getOwnerComponent().getRouter().navTo("requestList", {}, true);
            } else {
                this.getOwnerComponent().getRouter().navTo("requestList", {
                    "?query": { status: meta.key }
                }, true);
            }
        },

        _applyFilters: function () {
            var model = this.getView().getModel("requests");
            var allItems = model.getProperty("/allItems") || [];
            var selectedStatus = model.getProperty("/selectedStatus");
            var searchQuery = (model.getProperty("/searchQuery") || "").toLowerCase();
            var nameQuery = (model.getProperty("/employeeNameQuery") || "").toLowerCase();

            var filteredItems = allItems.filter(function (item) {
                var matchesStatus = RequestStatus.matchesFilter(item.status, selectedStatus);

                var matchesSearch =
                    !searchQuery ||
                    (item.requestNumber || "").toLowerCase().indexOf(searchQuery) !== -1 ||
                    (item.employeeName || "").toLowerCase().indexOf(searchQuery) !== -1 ||
                    (item.origin || "").toLowerCase().indexOf(searchQuery) !== -1 ||
                    (item.destination || "").toLowerCase().indexOf(searchQuery) !== -1 ||
                    (item.purpose || "").toLowerCase().indexOf(searchQuery) !== -1;

                var matchesName =
                    !nameQuery ||
                    (item.employeeName || "").toLowerCase().indexOf(nameQuery) !== -1;

                return matchesStatus && matchesSearch && matchesName;
            });

            model.setProperty("/items", filteredItems);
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
            var session = Auth.getSession();
            var model = this.getOwnerComponent().getModel("service");
            var message = this.byId("requestMessage");
            var requestsModel = this.getView().getModel("requests");

            if (message) {
                message.setVisible(false);
            }

            requestsModel.setProperty("/loading", true);
            requestsModel.setProperty("/items", []);
            requestsModel.setProperty("/allItems", []);

            if (!session || !model) {
                if (message) {
                    message.setText("Backend service is unavailable.");
                    message.setVisible(true);
                }

                requestsModel.setProperty("/loading", false);
                return;
            }

            try {
                var employeeBinding = model.bindList(
                    "/Employees",
                    undefined,
                    undefined,
                    [new Filter("userName", FilterOperator.EQ, session.username)],
                    { $select: "ID,userName,firstName,lastName" }
                );

                var employeeContexts = await employeeBinding.requestContexts(0, 1);

                if (!employeeContexts.length) {
                    employeeBinding.destroy();
                    throw new Error("Employee profile not found.");
                }

                var employee = employeeContexts[0].getObject();
                employeeBinding.destroy();

                var requestBinding = model.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    [new Filter("employee_ID", FilterOperator.EQ, employee.ID)],
                    {
                        $select:
                            "ID,requestNumber,employeeName,employee_ID,origin,destination," +
                            "purpose,travelMode,startDate,endDate,estimatedCost,currency,status,createdAt"
                    }
                );

                var requestContexts = await requestBinding.requestContexts(0, 1000);
                var requests = requestContexts.map(function (context) {
                    return context.getObject();
                });
                requestBinding.destroy();

                requests.sort(function (a, b) {
                    return (b.createdAt || "").localeCompare(a.createdAt || "");
                });

                var approvalBinding = model.bindList(
                    "/Approvals",
                    undefined,
                    undefined,
                    undefined,
                    { $select: "ID,travelRequest_ID,decision,comments,decisionDate" }
                );

                var approvalContexts = await approvalBinding.requestContexts(0, 500);
                var approvals = approvalContexts.map(function (context) {
                    return context.getObject();
                });
                approvalBinding.destroy();

                var approvalMap = {};

                approvals.sort(function (a, b) {
                    return (a.decisionDate || "").localeCompare(b.decisionDate || "");
                });

                approvals.forEach(function (approval) {
                    approvalMap[approval.travelRequest_ID] = approval;
                });

                var fallbackName = [
                    employee.firstName || "",
                    employee.lastName || ""
                ].join(" ").trim();

                var items = requests.map(function (request) {
                    var latestApproval = approvalMap[request.ID] || null;
                    var status = RequestStatus.normalizeStatus(request.status);
                    var cost = Number(request.estimatedCost || 0);

                    return {
                        ID: request.ID,
                        requestNumber: request.requestNumber || "—",
                        employeeName: request.employeeName || fallbackName || "Unknown",
                        origin: request.origin || "",
                        destination: request.destination || "",
                        purpose: request.purpose || "",
                        travelMode: request.travelMode || "Not specified",
                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),
                        costDisplay:
                            (request.currency || "EUR") +
                            " " +
                            cost.toFixed(2),
                        status: status,
                        statusState: RequestStatus.getStatusState(status),
                        adminComments:
                            latestApproval && latestApproval.comments
                                ? latestApproval.comments
                                : "—"
                    };
                }.bind(this));

                requestsModel.setProperty("/allItems", items);
                this._applyFilters();

            } catch (error) {
                console.error("My Travel Requests loading error:", error);

                if (message) {
                    message.setText(error.message || "Unable to load your travel requests.");
                    message.setVisible(true);
                }
            } finally {
                requestsModel.setProperty("/loading", false);
            }
        }
    });
});
