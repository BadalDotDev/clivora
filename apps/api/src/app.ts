import { healthResponseSchema, type HealthResponse } from '@clivora/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createApiErrorHandler, createAuthUserLookup } from './app-helpers';
import type { Config } from './config';
import { prisma } from './lib/prisma';
import { createAuthRouter } from './routes/auth.routes';
import cookieParser from 'cookie-parser';
import { createClinicAppointmentsRouter } from './routes/clinic-appointments.routes';
import { createClinicBranchRouter } from './routes/clinic-branch.routes';
import { createClinicClosuresRouter } from './routes/clinic-closures.routes';
import { createClinicDoctorAssignmentRouter } from './routes/clinic-doctor-assignment.routes';
import { createClinicDoctorRouter } from './routes/clinic-doctor.routes';
import { createClinicScheduleRouter } from './routes/clinic-schedule.routes';
import { createClinicServiceRouter } from './routes/clinic-service.routes';
import { createClinicSettingsRouter } from './routes/clinic-settings.routes';
import { createDoctorAppointmentsRouter } from './routes/doctor-appointments.routes';
import { createDoctorScheduleRouter } from './routes/doctor-schedule.routes';
import { createInviteRouter } from './routes/invite.routes';
import { createMaintenanceRouter } from './routes/maintenance.routes';
import { mountPostConsultationRoutes } from './routes/post-consultation-routes.mount';
import { createPlatformClinicRouter } from './routes/platform-clinic.routes';
import { createPublicBookingManageRouter } from './routes/public-booking-manage.routes';
import { createPublicBookingPaymentsRouter } from './routes/public-booking-payments.routes';
import { createPublicBookingsRouter } from './routes/public-bookings.routes';
import { createPublicCatalogRouter } from './routes/public-catalog.routes';
import { createPublicSlotsRouter } from './routes/public-slots.routes';
import { mountRazorpayWebhookRoute } from './routes/razorpay-webhook.routes';
import { mountVideoRoutes } from './routes/video-routes.mount';
import { createAvailabilityService } from './services/availability.service';
import { createBookingCancelService } from './services/booking-cancel.service';
import { createBookingConfirmService } from './services/booking-confirm.service';
import { createBookingManageService } from './services/booking-manage.service';
import { createBookingOtpService } from './services/booking-otp.service';
import { createBookingRescheduleService } from './services/booking-reschedule.service';
import { createBranchService } from './services/branch.service';
import { createClinicAppointmentsActionsService } from './services/clinic-appointments-actions.service';
import { createClinicAppointmentsService } from './services/clinic-appointments.service';
import { createClinicService } from './services/clinic.service';
import { createClinicSettingsService } from './services/clinic-settings.service';
import { createDoctorAppointmentsService } from './services/doctor-appointments.service';
import { createDoctorAssignmentService } from './services/doctor-assignment.service';
import { createDoctorService } from './services/doctor.service';
import { createEmailService } from './services/email.service';
import { createMaintenanceCleanupService } from './services/maintenance-cleanup.service';
import { createPasswordResetService } from './services/password-reset.service';
import { createPaymentOrderService } from './services/payment-order.service';
import { createPaymentVerifyService } from './services/payment-verify.service';
import { createPaymentWebhookService } from './services/payment-webhook.service';
import { createPublicCatalogService } from './services/public-catalog.service';
import { createRazorpayClient } from './services/razorpay-client';
import { createServiceService } from './services/service.service';
import { createSlotHoldService } from './services/slot-hold.service';
import { createTimeOffService } from './services/time-off.service';

export function createApp(config: Config): Express {
  const app = express();
  app.locals.authUserLookup = createAuthUserLookup(prisma);
  const maintenanceService = createMaintenanceCleanupService({ prisma });
  const emailService = createEmailService(config);
  const availabilityService = createAvailabilityService({ prisma });
  const branchService = createBranchService({ prisma });
  const clinicAppointmentsService = createClinicAppointmentsService({ prisma });
  const clinicAppointmentsActionsService = createClinicAppointmentsActionsService({
    prisma,
    emailService,
  });
  const clinicService = createClinicService({ prisma });
  const clinicSettingsService = createClinicSettingsService({ prisma });
  const doctorAppointmentsService = createDoctorAppointmentsService({ prisma });
  const doctorAssignmentService = createDoctorAssignmentService({ prisma });
  const doctorService = createDoctorService({ prisma });
  const serviceService = createServiceService({ prisma });
  const publicCatalogService = createPublicCatalogService({ prisma });
  const bookingOtpService = createBookingOtpService({
    prisma,
    emailService,
    otpSecret: config.otpSecret,
  });
  const bookingConfirmService = createBookingConfirmService({ prisma, emailService });
  const bookingManageService = createBookingManageService({ prisma });
  const bookingCancelService = createBookingCancelService({ prisma, emailService });
  const bookingRescheduleService = createBookingRescheduleService({ prisma, emailService });
  const razorpayClient = createRazorpayClient(config.razorpay);
  const paymentOrderService = createPaymentOrderService({
    prisma,
    razorpayConfig: config.razorpay,
    razorpayClient,
  });
  const paymentVerifyService = createPaymentVerifyService({
    prisma,
    emailService,
    razorpayConfig: config.razorpay,
    razorpayClient,
  });
  const paymentWebhookService = createPaymentWebhookService({
    prisma,
    emailService,
    razorpayConfig: config.razorpay,
  });
  const slotHoldService = createSlotHoldService({ prisma });
  const timeOffService = createTimeOffService({ prisma, emailService });
  const passwordResetService = createPasswordResetService({
    prisma,
    emailService,
    webOrigin: config.webOrigin,
  });
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === config.webOrigin) {
          callback(null, true);
          return;
        }

        callback(null, false);
      },
      credentials: true,
    }),
  );
  mountRazorpayWebhookRoute(app, paymentWebhookService);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/auth', createAuthRouter(config, passwordResetService));
  app.use(
    '/clinic/appointments',
    createClinicAppointmentsRouter(
      config,
      clinicAppointmentsService,
      clinicAppointmentsActionsService,
    ),
  );
  app.use('/clinic/branches', createClinicBranchRouter(config, branchService));
  app.use('/clinic/closures', createClinicClosuresRouter(config, timeOffService));
  app.use('/clinic/doctors', createClinicDoctorRouter(config, doctorService));
  app.use('/clinic/doctors', createClinicDoctorAssignmentRouter(config, doctorAssignmentService));
  app.use(
    '/clinic/doctors',
    createClinicScheduleRouter(config, availabilityService, timeOffService),
  );
  app.use('/clinic/services', createClinicServiceRouter(config, serviceService));
  app.use('/clinic/settings', createClinicSettingsRouter(config, clinicSettingsService));
  app.use('/doctor', createDoctorAppointmentsRouter(config, doctorAppointmentsService));
  app.use('/doctor', createDoctorScheduleRouter(config, availabilityService, timeOffService));
  mountVideoRoutes(app, config, prisma, emailService);
  mountPostConsultationRoutes(app, config, prisma, emailService);
  app.use('/invites', createInviteRouter(config, emailService));
  app.use('/internal/maintenance', createMaintenanceRouter(config, maintenanceService));
  app.use('/platform/clinics', createPlatformClinicRouter(config, clinicService));
  app.use('/public', createPublicCatalogRouter(publicCatalogService));
  app.use('/public', createPublicSlotsRouter(slotHoldService));
  app.use('/public/bookings', createPublicBookingsRouter(bookingOtpService, bookingConfirmService));
  app.use(
    '/public/bookings',
    createPublicBookingManageRouter({
      lookupBookingByManageToken: bookingManageService.lookupBookingByManageToken,
      cancelBookingByManageToken: bookingCancelService.cancelBookingByManageToken,
      listRescheduleSlots: bookingRescheduleService.listRescheduleSlots,
      rescheduleBookingByManageToken: bookingRescheduleService.rescheduleBookingByManageToken,
    }),
  );
  app.use(
    '/public/bookings',
    createPublicBookingPaymentsRouter(paymentOrderService, paymentVerifyService),
  );
  app.get('/health', (_req, res) => {
    const body: HealthResponse = healthResponseSchema.parse({
      status: 'ok',
      service: 'clivora-api',
      version: config.version,
      time: new Date().toISOString(),
    });
    res.json(body);
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  app.use(createApiErrorHandler());

  return app;
}
