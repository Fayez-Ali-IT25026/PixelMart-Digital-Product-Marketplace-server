import { Schema, model } from 'mongoose';

export interface IContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read';
  createdAt?: Date;
  updatedAt?: Date;
}

const contactMessageSchema = new Schema<IContactMessage>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'read'], default: 'new' },
  },
  { timestamps: true, collection: 'contact_messages' }
);

export const ContactMessage = model<IContactMessage>(
  'ContactMessage',
  contactMessageSchema
);
