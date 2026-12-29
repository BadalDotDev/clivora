export class AppointmentNotFoundError extends Error {
  constructor() {
    super('Appointment not found.');
    this.name = 'AppointmentNotFoundError';
  }
}

export class AppointmentInvalidTransitionError extends Error {
  constructor() {
    super('This status transition is not allowed for the appointment.');
    this.name = 'AppointmentInvalidTransitionError';
  }
}

export class AppointmentNotStartedError extends Error {
  constructor() {
    super('This appointment cannot be marked completed or no-show before it starts.');
    this.name = 'AppointmentNotStartedError';
  }
}
