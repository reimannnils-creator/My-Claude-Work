import Foundation
public enum AVSpeechSynthesisVoiceQuality: Int { case `default` = 1, enhanced = 2, premium = 3 }
open class AVSpeechSynthesisVoice {
    public init?(language: String?) {}
    public init?(identifier: String) {}
    public var identifier: String { "" }
    public var name: String { "" }
    public var language: String { "" }
    public var quality: AVSpeechSynthesisVoiceQuality { .default }
    public struct Traits: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let isNoveltyVoice = Traits(rawValue: 1); public static let isPersonalVoice = Traits(rawValue: 2) }
    public var voiceTraits: Traits { [] }
    public class func speechVoices() -> [AVSpeechSynthesisVoice] { [] }
    public class func currentLanguageCode() -> String { "de-DE" }
}
public let AVSpeechUtteranceMinimumSpeechRate: Float = 0
public let AVSpeechUtteranceMaximumSpeechRate: Float = 1
public let AVSpeechUtteranceDefaultSpeechRate: Float = 0.5
open class AVSpeechUtterance {
    public init(string: String) {}
    public var voice: AVSpeechSynthesisVoice?
    public var rate: Float = 0.5
    public var pitchMultiplier: Float = 1
    public var volume: Float = 1
    public var preUtteranceDelay: TimeInterval = 0
    public var postUtteranceDelay: TimeInterval = 0
}
public enum AVSpeechBoundary: Int { case immediate, word }
public protocol AVSpeechSynthesizerDelegate: NSObjectProtocol {
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance)
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance)
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance)
}
public extension AVSpeechSynthesizerDelegate {
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {}
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {}
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {}
}
open class AVSpeechSynthesizer {
    public init() {}
    public weak var delegate: AVSpeechSynthesizerDelegate?
    public var isSpeaking: Bool { false }
    public var isPaused: Bool { false }
    public func speak(_ utterance: AVSpeechUtterance) {}
    @discardableResult public func stopSpeaking(at boundary: AVSpeechBoundary) -> Bool { true }
}
// --- Audio-Sitzung
public struct AVAudioSessionCategory: Equatable, Hashable { public static let playback = AVAudioSessionCategory(); public static let playAndRecord = AVAudioSessionCategory(); public static let ambient = AVAudioSessionCategory() }
public struct AVAudioSessionMode: Equatable, Hashable { public static let spokenAudio = AVAudioSessionMode(); public static let measurement = AVAudioSessionMode(); public static let voiceChat = AVAudioSessionMode(); public static let `default` = AVAudioSessionMode() }
public final class AVAudioSession {
    public struct CategoryOptions: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let defaultToSpeaker = CategoryOptions(rawValue: 1), allowBluetooth = CategoryOptions(rawValue: 2), duckOthers = CategoryOptions(rawValue: 4), mixWithOthers = CategoryOptions(rawValue: 8) }
    public struct SetActiveOptions: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let notifyOthersOnDeactivation = SetActiveOptions(rawValue: 1) }
    public enum InterruptionType: UInt { case began = 1, ended = 0 }
    public static func sharedInstance() -> AVAudioSession { AVAudioSession() }
    public static let interruptionNotification = Notification.Name("AVAudioSessionInterruptionNotification")
    public func setCategory(_ category: AVAudioSessionCategory, mode: AVAudioSessionMode, options: CategoryOptions = []) throws {}
    public func setActive(_ active: Bool, options: SetActiveOptions = []) throws {}
}
public let AVAudioSessionInterruptionTypeKey = "AVAudioSessionInterruptionTypeKey"
public final class AVAudioApplication {
    public enum recordPermission: Int { case undetermined, denied, granted }
    public static let shared = AVAudioApplication()
    public var recordPermission: recordPermission { .undetermined }
    public static func requestRecordPermission(completionHandler: @escaping (Bool) -> Void) { completionHandler(true) }
    public static func requestRecordPermission() async -> Bool { true }
}
// --- Audio-Engine
public typealias AVAudioFrameCount = UInt32
public typealias AVAudioNodeBus = Int
open class AVAudioFormat: Equatable { public init?(standardFormatWithSampleRate sampleRate: Double, channels: UInt32) {}; public var sampleRate: Double { 0 }; public var channelCount: UInt32 { 0 }
    public static func == (a: AVAudioFormat, b: AVAudioFormat) -> Bool { a === b } }
open class AVAudioBuffer { public var format: AVAudioFormat { AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)! } }
public typealias AVAudioFramePosition = Int64
public typealias AVAudioPacketCount = UInt32
public let AVFormatIDKey = "AVFormatIDKey", AVSampleRateKey = "AVSampleRateKey", AVNumberOfChannelsKey = "AVNumberOfChannelsKey"
public let AVLinearPCMBitDepthKey = "AVLinearPCMBitDepthKey", AVLinearPCMIsFloatKey = "AVLinearPCMIsFloatKey", AVLinearPCMIsBigEndianKey = "AVLinearPCMIsBigEndianKey"
public let kAudioFormatLinearPCM: UInt32 = 0x6c70636d
public enum AVAudioCommonFormat: UInt { case otherFormat = 0, pcmFormatFloat32, pcmFormatFloat64, pcmFormatInt16, pcmFormatInt32 }
open class AVAudioFile {
    public init(forReading fileURL: URL) throws {}
    public init(forWriting fileURL: URL, settings: [String: Any], commonFormat format: AVAudioCommonFormat, interleaved: Bool) throws {}
    public func write(from buffer: AVAudioPCMBuffer) throws {}
    public var length: AVAudioFramePosition { 0 }
    public var processingFormat: AVAudioFormat { AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)! }
    public func read(into buffer: AVAudioPCMBuffer) throws {}
}
public enum AVAudioConverterInputStatus: Int { case haveData, noDataNow, endOfStream }
public enum AVAudioConverterOutputStatus: Int { case haveData, inputRanDry, endOfStream, error }
public typealias AVAudioConverterInputBlock = (AVAudioPacketCount, UnsafeMutablePointer<AVAudioConverterInputStatus>) -> AVAudioBuffer?
open class AVAudioConverter {
    public init?(from fromFormat: AVAudioFormat, to toFormat: AVAudioFormat) {}
    public func convert(to outputBuffer: AVAudioBuffer, error outError: UnsafeMutablePointer<NSError?>?, withInputFrom inputBlock: AVAudioConverterInputBlock) -> AVAudioConverterOutputStatus { .haveData }
}
open class AVAudioPCMBuffer: AVAudioBuffer {
    public init?(pcmFormat: AVAudioFormat, frameCapacity: AVAudioFrameCount) {}
    public var frameLength: AVAudioFrameCount = 0
    public var frameCapacity: AVAudioFrameCount { 0 }
    public var floatChannelData: UnsafePointer<UnsafeMutablePointer<Float>>? { nil }
}
open class AVAudioTime {}
open class AVAudioNode {
    public init() {}
    public func installTap(onBus bus: AVAudioNodeBus, bufferSize: AVAudioFrameCount, format: AVAudioFormat?, block tapBlock: @escaping AVAudioNodeTapBlock) {}
    public func removeTap(onBus bus: AVAudioNodeBus) {}
    public func outputFormat(forBus bus: AVAudioNodeBus) -> AVAudioFormat { AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)! }
}
public typealias AVAudioNodeTapBlock = (AVAudioPCMBuffer, AVAudioTime) -> Void
open class AVAudioMixerNode: AVAudioNode { public var outputVolume: Float = 1 }
open class AVAudioInputNode: AVAudioNode { public func setVoiceProcessingEnabled(_ enabled: Bool) throws {}; public var isVoiceProcessingEnabled: Bool { false }; public var isVoiceProcessingAGCEnabled: Bool = true }
open class AVAudioPlayerNode: AVAudioNode {
    public struct BufferOptions: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }; public static let interrupts = BufferOptions(rawValue: 2) }
    public func scheduleBuffer(_ buffer: AVAudioPCMBuffer, at when: AVAudioTime?, options: BufferOptions = [], completionHandler: (() -> Void)? = nil) {}
    public var isPlaying: Bool { false }
    public var volume: Float = 1
    public func play() {}
    public func stop() {}
}
open class AVAudioEngine {
    public init() {}
    public var inputNode: AVAudioInputNode { AVAudioInputNode() }
    public var mainMixerNode: AVAudioMixerNode { AVAudioMixerNode() }
    public var isRunning: Bool { false }
    public func attach(_ node: AVAudioNode) {}
    public func connect(_ node1: AVAudioNode, to node2: AVAudioNode, format: AVAudioFormat?) {}
    public func prepare() {}
    public func start() throws {}
    public func stop() {}
}
public extension Notification.Name { static let AVAudioEngineConfigurationChange = Notification.Name("AVAudioEngineConfigurationChangeNotification") }

// --- AVAudioPlayer (Cloud-Stimme)
public protocol AVAudioPlayerDelegate: AnyObject {
    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool)
}
open class AVAudioPlayer {
    public init(contentsOf url: URL) throws {}
    public init(data: Data) throws {}
    public weak var delegate: AVAudioPlayerDelegate?
    public var enableRate: Bool = false
    public var rate: Float = 1
    public var volume: Float = 1
    public var isPlaying: Bool { false }
    public var duration: TimeInterval { 0 }
    public var currentTime: TimeInterval = 0
    @discardableResult public func prepareToPlay() -> Bool { true }
    @discardableResult public func play() -> Bool { true }
    public func stop() {}
    public func pause() {}
}
