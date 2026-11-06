// ChainRunner.swift – führt KI-Ketten aus: mehrere Schritte, jeder mit eigenem Modell
// (Text oder Bild), Ergebnisse werden per {{input}}, {{previous}}, {{step1}} … weitergereicht.

import Foundation

struct ChainOutcome {
    var run: ChainRun
    var finalText: String
    var imageIDs: [String]
}

@MainActor
struct ChainRunner {
    let store: AppStore

    static func fill(_ template: String, input: String, outputs: [String]) -> String {
        var t = template.replacingOccurrences(of: "{{input}}", with: input)
        t = t.replacingOccurrences(of: "{{previous}}", with: outputs.last ?? input)
        for (i, o) in outputs.enumerated() {
            t = t.replacingOccurrences(of: "{{step\(i + 1)}}", with: o)
        }
        return t
    }

    func run(_ chain: Chain, input: String, conversationID: String?, currentModel: ModelRef?, onUpdate: (ChainRun) -> Void) async -> ChainOutcome {
        var run = ChainRun(chainID: chain.id, chainName: chain.name, input: input,
                           steps: chain.steps.map { ChainRun.StepResult(stepID: $0.id, title: $0.title, status: .pending) })
        var outputs: [String] = []
        var images: [String] = []
        onUpdate(run)
        for (i, step) in chain.steps.enumerated() {
            if Task.isCancelled { break }
            let prompt = ChainRunner.fill(step.prompt, input: input, outputs: outputs)
            run.steps[i].status = .running
            switch step.kind {
            case .text:
                let ref = step.specificModel.flatMap { store.isUsable($0) ? $0 : nil } ?? Backends.resolve(hint: step.model, current: currentModel, store: store)
                guard let ref else {
                    run.steps[i].status = .failed
                    run.steps[i].output = "Kein Modell für „\(step.model.rawValue)“ eingerichtet."
                    onUpdate(run)
                    return ChainOutcome(run: run, finalText: outputs.last ?? "", imageIDs: images)
                }
                run.steps[i].modelLabel = store.displayName(ref)
                onUpdate(run)
                do {
                    let text = try await Backends.complete(model: ref, system: Prompts.chainStep, user: prompt, store: store)
                    outputs.append(text)
                    run.steps[i].output = text
                    run.steps[i].status = .done
                } catch {
                    run.steps[i].output = error.localizedDescription
                    run.steps[i].status = .failed
                    onUpdate(run)
                    return ChainOutcome(run: run, finalText: outputs.last ?? "", imageIDs: images)
                }
            case .image:
                run.steps[i].modelLabel = store.settings.imageEngine.displayName
                onUpdate(run)
                let tb = ToolBox(store: store)
                let (p, key, model) = tb.imageBackend()
                do {
                    let r = try await ImageGenerator.generate(ImageRequest(prompt: String(prompt.prefix(3800))), engine: store.settings.imageEngine, provider: p, apiKey: key, model: model)
                    let g = store.saveImage(r, prompt: prompt, provider: store.settings.imageEngine.displayName, style: nil, conversationID: conversationID)
                    images.append(g.id)
                    run.steps[i].imageID = g.id
                    run.steps[i].output = "Bild erzeugt."
                    run.steps[i].status = .done
                    outputs.append(prompt)
                } catch {
                    run.steps[i].output = error.localizedDescription
                    run.steps[i].status = .failed
                    onUpdate(run)
                    return ChainOutcome(run: run, finalText: outputs.last ?? "", imageIDs: images)
                }
            }
            onUpdate(run)
        }
        let lastText = chain.steps.last?.kind == .image ? "" : (outputs.last ?? "")
        return ChainOutcome(run: run, finalText: lastText, imageIDs: images)
    }
}
