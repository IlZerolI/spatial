[**SPATIAL API**](../../../../README.md)

***

[SPATIAL API](../../../../modules.md) / [components/ui/ErrorBoundary](../README.md) / withErrorBoundary

# Function: withErrorBoundary()

> **withErrorBoundary**\<`P`\>(`WrappedComponent`, `fallback`, `options?`): (`props`) => `Element`

Defined in: src/components/ui/ErrorBoundary.tsx:49

## Type Parameters

### P

`P` *extends* `object`

## Parameters

### WrappedComponent

`ComponentType`\<`P`\>

### fallback

`ReactNode` \| ((`error`, `reset`) => `ReactNode`)

### options?

#### onError?

(`error`, `errorInfo`) => `void`

## Returns

(`props`) => `Element`
