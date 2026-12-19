import type { RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import { ContactMessage } from './contact-message.model.js';
import { contactMessageSchema } from './contact.validation.js';

/** POST /api/v1/public/contact */
export const submitMessage: RequestHandler = async (req, res) => {
  const parsed = contactMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid contact message', validationErrors(parsed.error));
  }

  // Success is only reported after the message is actually stored.
  const saved = await ContactMessage.create(parsed.data);

  res.status(201).json({
    success: true,
    message: 'Thanks - your message was received.',
    data: { id: saved._id.toString() },
  });
};
