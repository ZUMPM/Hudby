import React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import * as JSXDevRuntime from "react/jsx-dev-runtime";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";

export default React;
export * from "react";
export const jsx = JSXRuntime.jsx;
export const jsxs = JSXRuntime.jsxs;
export const jsxDEV = JSXDevRuntime.jsxDEV;
export const createRoot = ReactDOMClient.createRoot;
export const hydrateRoot = ReactDOMClient.hydrateRoot;
export const createPortal = ReactDOM.createPortal;
export const flushSync = ReactDOM.flushSync;
export const render = ReactDOM.render;
export const unmountComponentAtNode = ReactDOM.unmountComponentAtNode;
