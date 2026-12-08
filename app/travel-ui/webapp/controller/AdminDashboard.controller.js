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

    function formatWaitingBanner(count) {
        if (count === 0) {
            return "No requests are waiting for your approval";
        }
        if (count === 1) {
            return "1 request is waiting for your approval";
        }
        return count + " requests are waiting for your approval";
    }

    return Controller.extend("berlin.travel.ui.controller.AdminDashboard", {

        onInit: function () {
            this._decisionInProgress = false;

            this.getView().setModel(new JSONModel({
                greeting: getGreetingPrefix(),
                todayText: getTodayFormatted(),
                summaryText: "No requests are waiting for your approval",
                totalRequests: 0,
                pendingRequests: 0,
                approvedRequests: 0,
                rejectedRequests: 0,
                pendingActionItems: [],
                recentRequests: [],
                loading: true
            }), "adminDashboard");

            this.getOwnerComponent()
                .getRouter()
                .getRoute("adminDashboard")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            var model = this.getView().getModel("adminDashboard");

            model.setProperty("/greeting", getGreetingPrefix());
            model.setProperty("/todayText", getTodayFormatted());

            this._loadDashboardData();
        },

        _formatDate: function (value) {
            if (!value) {
                return "";
            }
            var date = new Date(value + "T00:00:00");
            return isNaN(date.getTime()) ? value : date.toLocaleDateString();
        },

        _loadDashboardData: async function () {
            var service = this.getOwnerComponent().getModel("service");
            var model = this.getView().getModel("adminDashboard");

            if (!service) {
                model.setProperty("/loading", false);
                return;
            }

            model.setProperty("/loading", true);

            try {
                var requestBinding = service.bindList(
                    "/TravelRequests",
                    null,
                    null,
                    [],
                    {
                        $select:
                            "ID,requestNumber,employeeName,origin,destination," +
                            "startDate,endDate,estimatedCost,currency,status,createdAt"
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

                var toRow = function (request) {
                    var status = RequestStatus.normalizeStatus(request.status);
                    var cost = Number(request.estimatedCost || 0);
                    return {
                        ID: request.ID,
                        requestNumber: request.requestNumber || "—",
                        employeeName: request.employeeName || "Unknown",
                        routeDisplay: (request.origin || "") + " → " + (request.destination || ""),
                        travelDates:
                            this._formatDate(request.startDate) +
                            " – " +
                            this._formatDate(request.endDate),
                        costDisplay: (request.currency || "EUR") + " " + cost.toFixed(2),
                        status: status,
                        statusState: RequestStatus.getStatusState(status)
                    };
                }.bind(this);

                var pendingActionItems = sorted.filter(function (request) {
                    return RequestStatus.matchesFilter(request.status, "SUBMITTED");
                }).slice(0, 5).map(toRow);

                var recentRequests = sorted.slice(0, 5).map(toRow);

                model.setProperty("/totalRequests", counts.totalRequests);
                model.setProperty("/pendingRequests", counts.pendingRequests);
                model.setProperty("/approvedRequests", counts.approvedRequests);
                model.setProperty("/rejectedRequests", counts.rejectedRequests);
                model.setProperty("/summaryText", formatWaitingBanner(counts.pendingRequests));
                model.setProperty("/pendingActionItems", pendingActionItems);
                model.setProperty("/recentRequests", recentRequests);
            } catch (error) {
                console.error("Could not load admin dashboard data:", error);
            } finally {
                model.setProperty("/loading", false);
            }
        },

        onAllRequests: function () {
            this.getOwnerComponent().getRouter().navTo("allRequests");
        },

        onPendingRequests: function () {
            this.getOwnerComponent().getRouter().navTo("allRequests", {
                "?query": { status: "SUBMITTED" }
            });
        },

        onApprovedRequests: function () {
            this.getOwnerComponent().getRouter().navTo("allRequests", {
                "?query": { status: "APPROVED" }
            });
        },

        onRejectedRequests: function () {
            this.getOwnerComponent().getRouter().navTo("allRequests", {
                "?query": { status: "REJECTED" }
            });
        },

        onOpenRequest: function (event) {
            var context = event.getSource().getBindingContext("adminDashboard");
            if (!context) {
                return;
            }
            this.getOwnerComponent().getRouter().navTo("requestObject", {
                requestId: context.getProperty("ID")
            });
        },

        onApproveRequest: function (event) {
            var item = event.getSource()
                .getBindingContext("adminDashboard")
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
                .getBindingContext("adminDashboard")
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

            if (!model || this._decisionInProgress) {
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

                await this._loadDashboardData();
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
