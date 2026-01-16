export interface Disposable {
  dispose(): void | Promise<void>;
}

export type Unsubscribe = () => void;

export interface Subscribable<T = unknown> {
  subscribe(handler: (x: T) => void, options?: any): Unsubscribe;
}

