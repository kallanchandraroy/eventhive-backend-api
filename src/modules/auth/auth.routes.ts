import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware';
import * as authController from './auth.controller';
import { loginSchema, signupSchema } from './auth.schema';

const router = Router();

router.post('/signup', validate(signupSchema), authController.signup);
router.post('/login', validate(loginSchema), authController.login);

export default router;
