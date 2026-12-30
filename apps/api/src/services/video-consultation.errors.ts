export class NotVirtualAppointmentError extends Error {
  constructor() {
    super('This appointment is not a virtual consultation.');
    this.name = 'NotVirtualAppointmentError';
  }
}

export class ConsultationNotOpenError extends Error {
  readonly windowOpensAt: string;

  constructor(windowOpensAt: string) {
    super('The video consultation window has not opened yet.');
    this.name = 'ConsultationNotOpenError';
    this.windowOpensAt = windowOpensAt;
  }
}

export class ConsultationExpiredError extends Error {
  constructor() {
    super('The video consultation window has closed.');
    this.name = 'ConsultationExpiredError';
  }
}

export class ConsultationClosedError extends Error {
  constructor() {
    super('This video consultation has already ended or been cancelled.');
    this.name = 'ConsultationClosedError';
  }
}

export class AppointmentCancelledError extends Error {
  constructor() {
    super('This appointment is no longer active for video consultation.');
    this.name = 'AppointmentCancelledError';
  }
}

export class VideoRecoveryInvalidError extends Error {
  constructor() {
    super('Invalid or expired recovery code.');
    this.name = 'VideoRecoveryInvalidError';
  }
}
