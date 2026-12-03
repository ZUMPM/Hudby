import React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import * as JSXDevRuntime from "react/jsx-dev-runtime";
import * as ReactDOMModule from "react-dom";
import * as ReactDOMClientModule from "react-dom/client";

export default React;
export * from "react";
export const jsx = JSXRuntime.jsx;
export const jsxs = JSXRuntime.jsxs;
export const jsxDEV = JSXDevRuntime.jsxDEV;
export const ReactDOM = ReactDOMModule;
export const ReactDOMClient = ReactDOMClientModule;
export const createRoot = ReactDOMClientModule.createRoot;
export const hydrateRoot = ReactDOMClientModule.hydrateRoot;
export const createPortal = ReactDOMModule.createPortal;
export const flushSync = ReactDOMModule.flushSync;
export const render = ReactDOMModule.render;
export const unmountComponentAtNode = ReactDOMModule.unmountComponentAtNode;
