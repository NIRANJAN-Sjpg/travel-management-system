sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/Messaging",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../model/Auth"
], function (
    Controller,
    Messaging,
    JSONModel,
    Filter,
    FilterOperator,
    MessageBox,
    MessageToast,
    Auth
) {
    "use strict";

    return Controller.extend(
        "berlin.travel.ui.controller.CreateRequest",
        {
            onInit: function () {
                this._isEditMode = false;
                this._requestId = null;
                this._employeeId = null;

                this.getView().setModel(
                    new JSONModel({
                        pageTitle: "Create Travel Request",
                        saving: false,
                        savingDraft: false,
                        submitting: false
                    }),
                    "pageModel"
                );

                var router = this.getOwnerComponent().getRouter();
                var viewId = this.getView().getId();
                var isEditView = viewId.indexOf("editRequest") !== -1;

                if (isEditView) {
                    var editRoute = router.getRoute("editRequest");

                    if (editRoute) {
                        editRoute.attachPatternMatched(
                            this._onEditRouteMatched,
                            this
                        );
                    }
                } else {
                    router.getRoute("createRequest").attachPatternMatched(
                        this._onCreateRouteMatched,
                        this
                    );
                }
            },

            _resetSavingState: function () {
                var pageModel = this.getView().getModel("pageModel");

                pageModel.setProperty("/saving", false);
                pageModel.setProperty("/savingDraft", false);
                pageModel.setProperty("/submitting", false);
                this.getView().setBusy(false);
            },

            _onCreateRouteMatched: function () {
                this._isEditMode = false;
                this._requestId = null;
                this._resetSavingState();

                this._clearForm();

                this.getView().getModel("pageModel").setProperty(
                    "/pageTitle",
                    "Create Travel Request"
                );
            },

            _onEditRouteMatched: async function (event) {
                this._isEditMode = true;
                this._requestId =
                    event.getParameter("arguments").requestId;
                this._resetSavingState();

                this._clearForm();

                this.getView().getModel("pageModel").setProperty(
                    "/pageTitle",
                    "Edit Draft Travel Request"
                );

                await this._loadDraft();
            },

            _clearForm: function () {
                var employeeNameInput = this.byId("employeeNameInput");

                employeeNameInput.setValue("");
                employeeNameInput.setValueState("None");
                employeeNameInput.setValueStateText("");

                this.byId("originInput").setValue("");
                this.byId("destinationInput").setValue("");
                this.byId("purposeInput").setValue("");
                this.byId("travelModeSelect").setSelectedKey("Flight");
                this.byId("startDatePicker").setValue("");
                this.byId("endDatePicker").setValue("");
                this.byId("estimatedCostInput").setValue("");
            },

            onEmployeeNameChange: function (event) {
                var input = event.getSource();

                if (input.getValue().trim()) {
                    input.setValueState("None");
                    input.setValueStateText("");
                }
            },

            _getEmployee: async function () {
                var session = Auth.getSession();

                if (!session || session.role !== "Employee") {
                    throw new Error("Please log in as an employee.");
                }

                var model = this.getOwnerComponent().getModel("service");

                if (!model) {
                    throw new Error("Backend connection is unavailable.");
                }

                var employeeList = model.bindList(
                    "/Employees",
                    undefined,
                    undefined,
                    [
                        new Filter(
                            "userName",
                            FilterOperator.EQ,
                            session.username
                        )
                    ],
                    {
                        $select: "ID,userName,employeeId"
                    }
                );

                try {
                    var contexts =
                        await employeeList.requestContexts(0, 1);

                    if (!contexts.length) {
                        throw new Error("Employee record was not found.");
                    }

                    return contexts[0].getObject();
                } finally {
                    employeeList.destroy();
                }
            },

            _loadDraft: async function () {
                var view = this.getView();
                var requestList;

                view.setBusy(true);

                try {
                    var model = this.getOwnerComponent()
                        .getModel("service");

                    var employee = await this._getEmployee();

                    this._employeeId = employee.ID;

                    requestList = model.bindList(
                        "/TravelRequests",
                        undefined,
                        undefined,
                        [
                            new Filter(
                                "ID",
                                FilterOperator.EQ,
                                this._requestId
                            )
                        ]
                    );

                    var contexts =
                        await requestList.requestContexts(0, 1);

                    if (!contexts.length) {
                        throw new Error("Travel request was not found.");
                    }

                    var request = contexts[0].getObject();

                    if (request.employee_ID !== employee.ID) {
                        throw new Error(
                            "You cannot edit another employee's request."
                        );
                    }

                    if (request.status !== "DRAFT") {
                        throw new Error(
                            "Only draft requests can be edited."
                        );
                    }

                    this.byId("employeeNameInput").setValue(
                        request.employeeName || ""
                    );
                    this.byId("employeeNameInput").setValueState("None");
                    this.byId("originInput").setValue(request.origin || "");
                    this.byId("destinationInput").setValue(
                        request.destination || ""
                    );
                    this.byId("purposeInput").setValue(
                        request.purpose || ""
                    );
                    this.byId("travelModeSelect").setSelectedKey(
                        request.travelMode || "Flight"
                    );
                    this.byId("startDatePicker").setValue(
                        request.startDate || ""
                    );
                    this.byId("endDatePicker").setValue(
                        request.endDate || ""
                    );
                    this.byId("estimatedCostInput").setValue(
                        request.estimatedCost !== null &&
                            request.estimatedCost !== undefined
                            ? String(request.estimatedCost)
                            : ""
                    );

                } catch (error) {
                    MessageBox.error(
                        error.message || "Could not load draft request."
                    );

                    this.getOwnerComponent()
                        .getRouter()
                        .navTo("requestList");

                } finally {
                    if (requestList) {
                        requestList.destroy();
                    }
                    view.setBusy(false);
                }
            },

            _getFormData: function () {
                var employeeNameInput = this.byId("employeeNameInput");
                var employeeName = employeeNameInput.getValue().trim();
                var origin = this.byId("originInput").getValue().trim();
                var destination = this.byId("destinationInput")
                    .getValue().trim();
                var purpose = this.byId("purposeInput").getValue().trim();
                var travelMode = this.byId("travelModeSelect")
                    .getSelectedKey();
                var startDatePicker = this.byId("startDatePicker");
                var endDatePicker = this.byId("endDatePicker");
                var startDate = startDatePicker.getValue().trim();
                var endDate = endDatePicker.getValue().trim();
                var costValue = this.byId("estimatedCostInput")
                    .getValue().trim();

                if (!employeeName) {
                    employeeNameInput.setValueState("Error");
                    employeeNameInput.setValueStateText(
                        "Please enter your full name."
                    );
                } else {
                    employeeNameInput.setValueState("None");
                    employeeNameInput.setValueStateText("");
                }

                if (
                    !employeeName ||
                    !origin ||
                    !destination ||
                    !purpose ||
                    !startDate ||
                    !endDate ||
                    !costValue
                ) {
                    throw new Error(
                        !employeeName
                            ? "Please enter your full name and complete all required fields."
                            : "Please complete all required fields."
                    );
                }

                if (
                    !startDatePicker.isValidValue() ||
                    !endDatePicker.isValidValue() ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
                ) {
                    throw new Error(
                        "Please select valid start and end dates."
                    );
                }

                if (startDate > endDate) {
                    throw new Error(
                        "End date cannot be earlier than start date."
                    );
                }

                var estimatedCost = Number(costValue);

                if (
                    !Number.isFinite(estimatedCost) ||
                    estimatedCost < 0
                ) {
                    throw new Error(
                        "Please enter a valid non-negative estimated cost."
                    );
                }

                return {
                    employeeName: employeeName,
                    origin: origin,
                    destination: destination,
                    purpose: purpose,
                    travelMode: travelMode,
                    startDate: startDate,
                    endDate: endDate,
                    estimatedCost: estimatedCost.toFixed(2),
                    currency: "EUR"
                };
            },

            _extractBackendError: function (fallbackMessage) {
                var messages = Messaging.getMessageModel().getData() || [];
                var errorTexts = [];

                messages.forEach(function (message) {
                    if (
                        message &&
                        message.getType &&
                        message.getType() === "Error"
                    ) {
                        var text = message.getMessage();
                        if (text && errorTexts.indexOf(text) === -1) {
                            errorTexts.push(text);
                        }
                    }
                });

                Messaging.removeAllMessages();

                return errorTexts.length
                    ? errorTexts.join("\n")
                    : fallbackMessage;
            },

            onSaveDraft: function () {
                if (this.getView().getModel("pageModel").getProperty("/saving")) {
                    return;
                }

                this._saveRequest("DRAFT");
            },

            onSubmit: function () {
                var that = this;
                var pageModel = this.getView().getModel("pageModel");

                if (pageModel.getProperty("/saving")) {
                    return;
                }

                try {
                    this._getFormData();
                } catch (error) {
                    MessageBox.error(
                        error.message || "Please complete all required fields."
                    );
                    return;
                }

                MessageBox.confirm(
                    "Are you sure you want to submit this travel request?",
                    {
                        title: "Submit Travel Request",
                        actions: [
                            "Submit",
                            MessageBox.Action.CANCEL
                        ],
                        emphasizedAction: "Submit",
                        onClose: function (action) {
                            if (action === "Submit") {
                                that._saveRequest("SUBMITTED");
                            }
                        }
                    }
                );
            },

            _saveRequest: async function (status) {
                var pageModel = this.getView().getModel("pageModel");

                if (pageModel.getProperty("/saving")) {
                    return;
                }

                var formData;

                try {
                    formData = this._getFormData();
                } catch (validationError) {
                    MessageBox.error(
                        validationError.message ||
                            "Please complete all required fields."
                    );
                    return;
                }

                pageModel.setProperty("/saving", true);
                pageModel.setProperty("/savingDraft", status === "DRAFT");
                pageModel.setProperty("/submitting", status === "SUBMITTED");
                Messaging.removeAllMessages();

                try {
                    var model = this.getOwnerComponent()
                        .getModel("service");

                    var employee = await this._getEmployee();

                    this._employeeId = employee.ID;

                    var savedRequestId;

                    if (this._isEditMode) {
                        savedRequestId = await this._updateDraft(
                            model,
                            employee,
                            formData,
                            status
                        );
                    } else {
                        savedRequestId = await this._createRequest(
                            model,
                            employee,
                            formData,
                            status
                        );
                    }

                    MessageToast.show(
                        status === "DRAFT"
                            ? "Travel request saved as draft."
                            : "Travel request submitted successfully.",
                        {
                            closeOnBrowserNavigation: false
                        }
                    );

                    this.getOwnerComponent()
                        .getRouter()
                        .navTo("requestObject", {
                            requestId: savedRequestId
                        });

                } catch (error) {
                    console.error("Could not save travel request:", error);

                    var message = this._extractBackendError(
                        error.message || "Could not save travel request."
                    );

                    MessageBox.error(message);

                } finally {
                    this._resetSavingState();
                }
            },

            _createRequest: async function (
                model,
                employee,
                formData,
                status
            ) {
                var that = this;
                var payload = Object.assign({}, formData, {
                    employee_ID: employee.ID,
                    status: status
                });

                var list = model.bindList("/TravelRequests");
                var created;

                try {
                    await new Promise(function (resolve, reject) {
                        var settled = false;

                        function onCreateCompleted(event) {
                            if (settled) {
                                return;
                            }

                            if (event.getParameter("context") !== created) {
                                return;
                            }

                            if (!event.getParameter("success")) {
                                settled = true;
                                list.detachCreateCompleted(onCreateCompleted);
                                reject(new Error(
                                    that._extractBackendError(
                                        "Could not save travel request."
                                    )
                                ));
                            }
                        }

                        list.attachCreateCompleted(onCreateCompleted);
                        created = list.create(payload, true);

                        created.created().then(function () {
                            if (!settled) {
                                settled = true;
                                list.detachCreateCompleted(onCreateCompleted);
                                resolve();
                            }
                        }, function (error) {
                            if (!settled) {
                                settled = true;
                                list.detachCreateCompleted(onCreateCompleted);
                                reject(error);
                            }
                        });
                    });

                    var createdObject = created.getObject();
                    var requestId =
                        (createdObject && createdObject.ID) ||
                        created.getProperty("ID");

                    if (!requestId) {
                        throw new Error(
                            "Travel request was saved, but its ID was not returned."
                        );
                    }

                    return requestId;
                } finally {
                    if (created && created.isTransient && created.isTransient()) {
                        try {
                            await created.delete("$direct");
                        } catch (ignore) {
                            // Ignore cleanup errors for canceled transient create.
                        }
                    }

                    list.destroy();
                }
            },

            _updateDraft: async function (
                model,
                employee,
                formData,
                status
            ) {
                var list = model.bindList(
                    "/TravelRequests",
                    undefined,
                    undefined,
                    [
                        new Filter(
                            "ID",
                            FilterOperator.EQ,
                            this._requestId
                        )
                    ]
                );

                try {
                    var contexts = await list.requestContexts(0, 1);

                    if (!contexts.length) {
                        throw new Error("Draft request was not found.");
                    }

                    var context = contexts[0];
                    var request = context.getObject();

                    if (request.employee_ID !== employee.ID) {
                        throw new Error(
                            "You cannot edit another employee's request."
                        );
                    }

                    if (request.status !== "DRAFT") {
                        throw new Error(
                            "Only draft requests can be edited."
                        );
                    }

                    // Update data fields while the record is still DRAFT,
                    // then transition status last so backend draft checks pass.
                    var fieldPromises = Object.keys(formData).map(function (key) {
                        return context.setProperty(key, formData[key]);
                    });

                    await Promise.all(fieldPromises);

                    if (status !== request.status) {
                        await context.setProperty("status", status);
                    }

                    return this._requestId;
                } finally {
                    list.destroy();
                }
            },

            onCancel: function () {
                if (this._isEditMode) {
                    this.getOwnerComponent()
                        .getRouter()
                        .navTo("requestObject", {
                            requestId: this._requestId
                        });
                } else {
                    this.getOwnerComponent()
                        .getRouter()
                        .navTo("employeeDashboard");
                }
            }
        }
    );
});
