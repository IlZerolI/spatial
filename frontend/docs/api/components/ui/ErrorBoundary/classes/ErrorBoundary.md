[**SPATIAL API**](../../../../README.md)

***

[SPATIAL API](../../../../modules.md) / [components/ui/ErrorBoundary](../README.md) / ErrorBoundary

# Class: ErrorBoundary

Defined in: src/components/ui/ErrorBoundary.tsx:15

## Extends

- `Component`\<`Props`, `State`\>

## Constructors

### Constructor

> **new ErrorBoundary**(`props`): `ErrorBoundary`

Defined in: node\_modules/@types/react/index.d.ts:1016

#### Parameters

##### props

`Props`

#### Returns

`ErrorBoundary`

#### Inherited from

`Component<Props, State>.constructor`

### Constructor

> **new ErrorBoundary**(`props`, `context`): `ErrorBoundary`

Defined in: node\_modules/@types/react/index.d.ts:1021

#### Parameters

##### props

`Props`

##### context

`any`

#### Returns

`ErrorBoundary`

#### Deprecated

#### See

[React Docs](https://legacy.reactjs.org/docs/legacy-context.html)

#### Inherited from

`Component<Props, State>.constructor`

## Properties

### state

> **state**: `State`

Defined in: src/components/ui/ErrorBoundary.tsx:16

#### Overrides

`Component.state`

## Methods

### getDerivedStateFromError()

> `static` **getDerivedStateFromError**(`error`): `State`

Defined in: src/components/ui/ErrorBoundary.tsx:18

#### Parameters

##### error

`Error`

#### Returns

`State`

***

### componentDidCatch()

> **componentDidCatch**(`error`, `errorInfo`): `void`

Defined in: src/components/ui/ErrorBoundary.tsx:22

Catches exceptions generated in descendant components. Unhandled exceptions will cause
the entire component tree to unmount.

#### Parameters

##### error

`Error`

##### errorInfo

`ErrorInfo`

#### Returns

`void`

#### Overrides

`Component.componentDidCatch`

***

### reset()

> **reset**(): `void`

Defined in: src/components/ui/ErrorBoundary.tsx:33

#### Returns

`void`

***

### render()

> **render**(): `ReactNode`

Defined in: src/components/ui/ErrorBoundary.tsx:38

#### Returns

`ReactNode`

#### Overrides

`Component.render`
