import Foundation
import AVFoundation
public enum SFSpeechRecognizerAuthorizationStatus: Int { case notDetermined, denied, restricted, authorized }
public enum SFSpeechRecognitionTaskHint: Int { case unspecified, dictation, search, confirmation }
open class SFSpeechRecognitionRequest { public var taskHint: SFSpeechRecognitionTaskHint = .unspecified; public var addsPunctuation = false; public var shouldReportPartialResults = false; public var requiresOnDeviceRecognition = false; public var contextualStrings: [String] = [] }
open class SFSpeechAudioBufferRecognitionRequest: SFSpeechRecognitionRequest { public override init() {}; public func append(_ b: AVAudioPCMBuffer) {}; public func endAudio() {} }
open class SFTranscription { public var formattedString: String { "" } }
open class SFSpeechRecognitionResult { public var bestTranscription: SFTranscription { SFTranscription() }; public var isFinal: Bool { false } }
open class SFSpeechRecognitionTask { public func cancel() {}; public func finish() {} }
open class SFSpeechRecognizer {
    public init?() {}
    public init?(locale: Locale) {}
    public var isAvailable: Bool { true }
    public var supportsOnDeviceRecognition: Bool { true }
    public class func authorizationStatus() -> SFSpeechRecognizerAuthorizationStatus { .notDetermined }
    public class func requestAuthorization(_ handler: @escaping (SFSpeechRecognizerAuthorizationStatus) -> Void) {}
    public func recognitionTask(with request: SFSpeechRecognitionRequest, resultHandler: @escaping (SFSpeechRecognitionResult?, Error?) -> Void) -> SFSpeechRecognitionTask { SFSpeechRecognitionTask() }
}
