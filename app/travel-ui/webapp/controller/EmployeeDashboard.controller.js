sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "../model/Auth",
    "../model/RequestStatus"
], function (Controller, JSONModel, Filter, FilterOperator, Auth, RequestStatus) {
    "use strict";

    function getGreetingPrefix() {
        var hour = new Date().getHours();
        if (hour < 12) {
            return "Good morning";
        }
        if (hour < 18) {
            return "Good afternoon";
        }
        return "Good evening";
    }

    function getTodayFormatted() {
        return new Date().toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        });
    }

    function formatPendingBanner(count) {
        if (count === 0) {
            return "No requests are pending approval";
        }
        if (count === 1) {
            return "1 request is pending approval";
        }
        return count + " requests are pending approval";
    }

    return Controller.extend("berlin.travel.ui.controller.EmployeeDashboard", {

        onInit: function () {
            this.getView().setModel(new JSONModel({
                greeting: getGreetingPrefix(),
                todayText: getTodayFormatted(),
                summaryText: "No requests are pending approval",
                totalRequests: 0,
                pendingRequests: 0,
                approvedRequests: 0,
                recentRequests: [],
                loading: true
            }), "dashboard");

            this.getOwnerComponent()
                .getRouter()
                .getRoute("employeeDashboard")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            var session = Auth.getSession();
            var dashboardModel = this.getView().getModel("dashboard");

            dashboardModel.setProperty("/greeting", getGreetingPrefix());
            dashboardModel.setProperty("/todayText", getTodayFormatted());

            this._loadDashboardData(session);
        },

        _formatDate: function (value) {
            if (!value) {
                return "";
            }
            var date = new Date(value + "T00:00:00");
            return isNaN(date.getTime()) ? value : date.toLocaleDateString();
        },

        _loadDashboardData: async function (session) {
            var service = this.getOwnerComponent().getModel("service");
            var dashboardModel = this.getView().getModel("dashboard");

            if (!service) {
                dashboardModel.setProperty("/loading", false);
                return;
            }

            dashboardModel.setProperty("/loading", true);

            try {
                var employeeBinding = service.bindList(
                    "/Employees",
                    null,
                    null,
                    [new Filter("userName", FilterOperator.EQ, session.username)]
                );

                var employeeContexts = await employeeBinding.requestContexts(0, 1);

                if (!employeeContexts.length) {
                    employeeBinding.destroy();
                    throw new Error("Employee record was not found.");
                }

                var employee = employeeContexts[0].getObject();
                employeeBinding.destroy();

                var requestBinding = service.bindList(
                    "/TravelRequests",
                    null,
                    null,
                    [new Filter("employee_ID", FilterOperator.EQ, employee.ID)],
                    {
                        $select:
                            "ID,requestNumber,employeeName,origin,destination," +
                            "startDate,endDate,status,createdAt"
                    }
                );

                var requestContexts = await requestBinding.requestContexts(0, 10000);
                var requests = requestContexts.map(function (context) {
                    return context.getObject();
                });
                requestBinding.destroy();

                var counts = RequestStatus.calculateCounts(requests);

                var sorted = requests.slice().sort(function (a, b) {
                    var byCreated = (b.createdAt || "").localeCompare(a.createdAt || "");
                    if (byCreated !== 0) {
                        return byCreated;
                    }
                    return (b.requestNumber || "").localeCompare(a.requestNumber || "");
                });

                var recent = sorted.slice(0, 5).map(function (request) {
                    var status = RequestStatus.normalizeStatus(request.status);
                    return {
                        ID: request.ID,
                        requestNumber: request.requestNumber || "—",
                        employeeName: request.employeeName || "Unknown",
                        routeDisplay: (request.origin || "") + " → " + (request.destination || ""),
                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),
                        status: status,
                        statusState: RequestStatus.getStatusState(status)
                    };
                }.bind(this));

                dashboardModel.setProperty("/totalRequests", counts.totalRequests);
                dashboardModel.setProperty("/pendingRequests", counts.pendingRequests);
                dashboardModel.setProperty("/approvedRequests", counts.approvedRequests);
                dashboardModel.setProperty("/summaryText", formatPendingBanner(counts.pendingRequests));
                dashboardModel.setProperty("/recentRequests", recent);
            } catch (error) {
                console.error("Could not load employee dashboard data:", error);
            } finally {
                dashboardModel.setProperty("/loading", false);
            }
        },

        onCreateRequest: function () {
            this.getOwnerComponent().getRouter().navTo("createRequest");
        },

        onMyRequests: function () {
            this.getOwnerComponent().getRouter().navTo("requestList");
        },

        onPendingRequests: function () {
            this.getOwnerComponent().getRouter().navTo("requestList", {
                "?query": { status: "SUBMITTED" }
            });
        },

        onApprovedRequests: function () {
            this.getOwnerComponent().getRouter().navTo("requestList", {
                "?query": { status: "APPROVED" }
            });
        },

        onOpenRequest: function (event) {
            var context = event.getSource().getBindingContext("dashboard");
            if (!context) {
                return;
            }
            this.getOwnerComponent().getRouter().navTo("requestObject", {
                requestId: context.getProperty("ID")
            });
        }
    });
});
