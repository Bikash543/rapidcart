import { configureStore } from "@reduxjs/toolkit";
import cartReducer from "./cartSlice";

// Each mounted provider owns its store, so requests never share a shopper's cart.
export function makeStore() {
  return configureStore({
    reducer: {
      cart: cartReducer,
    },
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
