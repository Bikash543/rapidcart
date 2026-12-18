import mongoose from "mongoose";

interface IUser {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  mobile?: string;
  deliveryApproved?: boolean;
  role: "user" | "deliveryBoy" | "admin";
}

const deliveryApproved = { type: Boolean, default: false };

const userSchema = new mongoose.Schema<IUser>({
  name: String,
  email: {
    type: String,
    unique: true,
    required: true,
  },
  googleId: {
    type: String,
    unique: true,
    sparse: true, // Password accounts have no Google ID.
  },
  password: {
    type: String,
    select: false, // Only password login needs to retrieve this hash.
    required: function (this: IUser): boolean {
      return !this.googleId;
    },
  },
  mobile: String,
  deliveryApproved,
  role: {
    type: String,
    enum: ["user", "deliveryBoy", "admin"],
    default: "user",
    required: true,
  },
});

const cachedUser = mongoose.models.User as mongoose.Model<IUser> | undefined;
// Next.js can keep the old schema in memory across a development reload.
if (cachedUser && !cachedUser.schema.path("deliveryApproved")) {
  cachedUser.schema.add({ deliveryApproved });
}

const User = cachedUser ?? mongoose.model<IUser>("User", userSchema);

export default User;
