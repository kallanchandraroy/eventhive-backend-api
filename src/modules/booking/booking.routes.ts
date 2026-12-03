import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { idParamSchema } from '../../utils/validators';
import * as bookingController from './booking.controller';
import { createBookingSchema } from './booking.schema';

const router = Router();

router.use(authenticate);

router.post('/', validate(createBookingSchema), bookingController.createBooking);
router.get('/', bookingController.listBookings);
router.patch('/:id/cancel', validate(idParamSchema, 'params'), bookingController.cancelBooking);

export default router;
