import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

// Each key is a product ID and its value is the quantity in the cart.
export type Cart = Record<number, number>;
export const MAX_QUANTITY = 99;
const initialState: Cart = {};

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addToCart(cart, action: PayloadAction<number>) {
      const id = action.payload;
      const quantity = cart[id] ?? 0;
      if (quantity < MAX_QUANTITY) cart[id] = quantity + 1;
    },
    removeOne(cart, action: PayloadAction<number>) {
      const id = action.payload;
      if (cart[id] > 1) cart[id] -= 1;
      else delete cart[id];
    },
    restoreCart(_cart, action: PayloadAction<Cart>) {
      return action.payload;
    },
    clearCart() {
      return initialState;
    },
  },
});

export const { addToCart, removeOne, restoreCart, clearCart } = cartSlice.actions;
export default cartSlice.reducer;
