import Foundation
public protocol Cancellable { func cancel() }
public final class AnyCancellable: Cancellable, Hashable {
    var c: (() -> Void)?
    public init(_ c: @escaping () -> Void) { self.c = c }
    public init<C: Cancellable>(_ c: C) { self.c = c.cancel }
    public func cancel() { c?(); c = nil }
    public static func == (a: AnyCancellable, b: AnyCancellable) -> Bool { a === b }
    public func hash(into h: inout Hasher) { h.combine(ObjectIdentifier(self)) }
    public func store(in set: inout Set<AnyCancellable>) { set.insert(self) }
    public func store(in set: inout [AnyCancellable]) { set.append(self) }
}
public protocol Publisher {
    associatedtype Output
    associatedtype Failure: Error
}
public extension Publisher {
    func sink(receiveValue: @escaping (Output) -> Void) -> AnyCancellable where Failure == Never { AnyCancellable {} }
    func sink(receiveCompletion: @escaping (Subscribers.Completion<Failure>) -> Void, receiveValue: @escaping (Output) -> Void) -> AnyCancellable { AnyCancellable {} }
    func map<T>(_ f: @escaping (Output) -> T) -> Publishers.Map<Self, T> { Publishers.Map() }
    func removeDuplicates() -> Self where Output: Equatable { self }
    func receive(on q: DispatchQueue) -> Self { self }
    func debounce(for t: TimeInterval, scheduler: DispatchQueue) -> Self { self }
}
public enum Subscribers { public enum Completion<F: Error> { case finished, failure(F) } }
public enum Publishers { public struct Map<P: Publisher, T>: Publisher { public typealias Output = T; public typealias Failure = P.Failure } }
public struct ObservableObjectPublisher: Publisher {
    public typealias Output = Void; public typealias Failure = Never
    public init() {}
    public func send() {}
}
public protocol ObservableObject: AnyObject {
    associatedtype ObjectWillChangePublisher: Publisher = ObservableObjectPublisher
    var objectWillChange: ObjectWillChangePublisher { get }
}
public extension ObservableObject where ObjectWillChangePublisher == ObservableObjectPublisher {
    var objectWillChange: ObservableObjectPublisher { ObservableObjectPublisher() }
}
@propertyWrapper public struct Published<Value> {
    public var wrappedValue: Value
    public init(wrappedValue: Value) { self.wrappedValue = wrappedValue }
    public init(initialValue: Value) { self.wrappedValue = initialValue }
    public struct Publisher: Combine.Publisher { public typealias Output = Value; public typealias Failure = Never }
    public var projectedValue: Publisher { get { Publisher() } set {} }
}
public final class PassthroughSubject<O, F: Error>: Publisher { public typealias Output = O; public typealias Failure = F; public init() {}; public func send(_ v: O) {} }
public final class CurrentValueSubject<O, F: Error>: Publisher { public typealias Output = O; public typealias Failure = F; public var value: O; public init(_ v: O) { value = v }; public func send(_ v: O) { value = v } }
