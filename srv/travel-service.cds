using { berlin.travel as db } from '../db/schema';

@requires: 'Employee'
service EmployeeService {

    entity Employees as projection on db.Employees;

    entity TravelRequests as projection on db.TravelRequests;

    @restrict: [
        {
            grant: 'READ',
            to: 'Employee',
            where: (travelRequest.employee.userName = $user)
        }
    ]
    entity Approvals as projection on db.Approvals;

    entity Bookings as projection on db.Bookings;

    entity Expenses as projection on db.Expenses;
}

@requires: 'Admin'
service AdminService {

    entity Employees as projection on db.Employees;

    entity TravelRequests as projection on db.TravelRequests;

    entity Approvals as projection on db.Approvals;

    entity Bookings as projection on db.Bookings;

    action decideTravelRequest(
        requestID : UUID,
        decision  : String(20),
        comments  : String(1000)
    ) returns String;
}