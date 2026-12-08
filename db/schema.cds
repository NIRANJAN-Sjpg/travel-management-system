
namespace berlin.travel;

using { cuid, managed } from '@sap/cds/common';

entity Employees : cuid, managed {
    employeeId  : String(20);
    userName    : String(80) not null;
    firstName   : String(60) not null;
    lastName    : String(60) not null;
    email       : String(120) not null;
    department  : String(80);
    designation : String(80);
    isActive    : Boolean default true;
}

entity TravelRequests : cuid, managed {
    requestNumber : String(30);
    employeeName  : String(100) not null;
    employee      : Association to Employees;
    destination   : String(100) not null;
    origin        : String(100) not null;
    purpose       : String(500) not null;
    travelMode    : String(20);
    startDate     : Date not null;
    endDate       : Date not null;
    estimatedCost : Decimal(12,2);
    currency      : String(3) default 'EUR';
    status        : String(40) default 'DRAFT';
}

entity Approvals : cuid, managed {
    travelRequest : Association to TravelRequests not null;
    decision      : String(30) not null;
    comments      : String(1000);
    decisionDate  : Timestamp;
}

entity Bookings : cuid, managed {
    travelRequest : Association to TravelRequests not null;
    bookingType   : String(30) not null;
    provider      : String(120);
    bookingRef    : String(100);
    startDate     : Date;
    endDate       : Date;
    cost          : Decimal(12,2);
    currency      : String(3) default 'EUR';
    status        : String(30) default 'PENDING';
    details       : LargeString;
}

entity Expenses : cuid, managed {
    travelRequest : Association to TravelRequests not null;
    category      : String(50) not null;
    description   : String(500);
    amount        : Decimal(12,2) not null;
    currency      : String(3) default 'EUR';
    expenseDate   : Date not null;
    status        : String(30) default 'SUBMITTED';
}
