// The classic page loads React once. Feature bundles use the small, explicit
// exports below. Native React routes import their own modules normally.
export { mount } from '../study-home'
export { show, clear } from './panels'
export { jsx, jsxs, Fragment } from 'react/jsx-runtime'
export {
  createElement, useCallback, useEffect, useId, useLayoutEffect, useMemo,
  useReducer, useRef, useState, useSyncExternalStore, useTransition,
} from 'react'
