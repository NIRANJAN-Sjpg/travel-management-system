sap.ui.define([], function () {
    "use strict";

    var EMPLOYEE_FILTER_META = {
        ALL: {
            key: "ALL",
            title: "My Travel Requests",
            subtitle: "View and manage all your business travel requests.",
            noDataText: "No travel requests found."
        },
        SUBMITTED: {
            key: "SUBMITTED",
            title: "Pending Requests",
            subtitle: "Requests submitted and awaiting administrator approval.",
            noDataText: "No pending requests found."
        },
        APPROVED: {
            key: "APPROVED",
            title: "Approved Requests",
            subtitle: "Approved business travel requests with administrator comments.",
            noDataText: "No approved requests found."
        },
        REJECTED: {
            key: "REJECTED",
            title: "Rejected Requests",
            subtitle: "Travel requests that were returned or rejected.",
            noDataText: "No rejected requests found."
        },
        DRAFT: {
            key: "DRAFT",
            title: "Draft Requests",
            subtitle: "Saved drafts ready to edit or submit.",
            noDataText: "No draft requests found."
        }
    };

    var ADMIN_FILTER_META = {
        ALL: {
            key: "ALL",
            title: "All Travel Requests",
            subtitle: "Review, approve, or reject employee travel requests.",
            noDataText: "No travel requests found."
        },
        SUBMITTED: {
            key: "SUBMITTED",
            title: "Pending Approval",
            subtitle: "Employee requests waiting for your approval decision.",
            noDataText: "No pending requests found."
        },
        APPROVED: {
            key: "APPROVED",
            title: "Approved Requests",
            subtitle: "Travel requests that have been approved.",
            noDataText: "No approved requests found."
        },
        REJECTED: {
            key: "REJECTED",
            title: "Rejected Requests",
            subtitle: "Travel requests that have been rejected.",
            noDataText: "No rejected requests found."
        },
        DRAFT: {
            key: "DRAFT",
            title: "Draft Requests",
            subtitle: "Employee requests still in draft state.",
            noDataText: "No draft requests found."
        }
    };

    function normalizeStatus(status) {
        return (status || "DRAFT").toUpperCase();
    }

    function normalizeFilterKey(filterKey) {
        var key = (filterKey || "ALL").toUpperCase();
        return EMPLOYEE_FILTER_META[key] ? key : "ALL";
    }

    function matchesFilter(requestStatus, filterKey) {
        var normalizedFilter = normalizeFilterKey(filterKey);

        if (normalizedFilter === "ALL") {
            return true;
        }

        return normalizeStatus(requestStatus) === normalizedFilter;
    }

    function calculateCounts(requests) {
        var list = requests || [];

        return {
            totalRequests: list.filter(function (request) {
                return matchesFilter(request.status, "ALL");
            }).length,
            pendingRequests: list.filter(function (request) {
                return matchesFilter(request.status, "SUBMITTED");
            }).length,
            approvedRequests: list.filter(function (request) {
                return matchesFilter(request.status, "APPROVED");
            }).length,
            rejectedRequests: list.filter(function (request) {
                return matchesFilter(request.status, "REJECTED");
            }).length
        };
    }

    function getStatusState(status) {
        switch (normalizeStatus(status)) {
            case "APPROVED":
                return "Success";
            case "REJECTED":
                return "Error";
            case "SUBMITTED":
                return "Information";
            case "DRAFT":
            default:
                return "None";
        }
    }

    function getFilterMeta(filterKey, role) {
        var key = normalizeFilterKey(filterKey);
        return role === "Admin"
            ? ADMIN_FILTER_META[key]
            : EMPLOYEE_FILTER_META[key];
    }

    return {
        normalizeStatus: normalizeStatus,
        normalizeFilterKey: normalizeFilterKey,
        matchesFilter: matchesFilter,
        calculateCounts: calculateCounts,
        getStatusState: getStatusState,
        getFilterMeta: getFilterMeta
    };
});
