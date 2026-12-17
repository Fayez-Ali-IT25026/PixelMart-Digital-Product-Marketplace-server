import { Types } from 'mongoose';

import { User } from './user.model.js';

export type UserContact = { _id: Types.ObjectId; name: string; email: string };

/** Loads name/email for a set of user ids as a Map keyed by id string. */
export async function userContactMap(ids: Types.ObjectId[]) {
  const unique = [...new Set(ids.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );

  if (unique.length === 0) return new Map<string, UserContact>();

  const users = await User.find({ _id: { $in: unique } })
    .select('name email')
    .lean<UserContact[]>();

  return new Map(users.map((user) => [user._id.toString(), user]));
}

/** Safe contact info for one user, or null when the account is gone. */
export async function userContact(id: Types.ObjectId) {
  return User.findById(id).select('name email').lean<UserContact | null>();
}
