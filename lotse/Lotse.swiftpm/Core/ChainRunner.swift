// ChainRunner.swift – führt KI-Ketten aus: mehrere Schritte, jeder mit eigenem Modell
// (Text, Bild, Agent, SVG, Datei). Ergebnisse werden per {{input}}, {{previous}}, {{step1}} … weitergereicht.

import Foundation

struct ChainOutcome {
    var run: ChainRun
    var finalText: String
    var imageIDs: [String]
    var fileIDs: [String] = []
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

    private func modelFor(_ step: ChainStep, currentModel: ModelRef?) -> ModelRef? {
        step.specificModel.flatMap { store.isUsable($0) ? $0 : nil } ?? Backends.resolve(hint: step.model, current: currentModel, store: store)
    }

    func run(_ chain: Chain, input: String, conversationID: String?, currentModel: ModelRef?, onUpdate: (ChainRun) -> Void) async -> ChainOutcome {
        var run = ChainRun(chainID: chain.id, chainName: chain.name, input: input,
                           steps: chain.steps.map { ChainRun.StepResult(stepID: $0.id, title: $0.title, status: .pending) })
        var outputs: [String] = []
        var images: [String] = []
        var files: [String] = []

        func fail(_ i: Int, _ message: String) -> ChainOutcome {
            run.steps[i].output = message
            run.steps[i].status = .failed
            onUpdate(run)
            return ChainOutcome(run: run, finalText: outputs.last ?? "", imageIDs: images, fileIDs: files)
        }

        onUpdate(run)
        for (i, step) in chain.steps.enumerated() {
            if Task.isCancelled { break }
            let prompt = ChainRunner.fill(step.prompt, input: input, outputs: outputs)
            run.steps[i].status = .running
            switch step.kind {
            case .text:
                guard let ref = modelFor(step, currentModel: currentModel) else {
                    return fail(i, "Kein Modell für „\(step.model.rawValue)“ eingerichtet.")
                }
                run.steps[i].modelLabel = store.displayName(ref)
                onUpdate(run)
                do {
                    let text = try await Backends.complete(model: ref, system: Prompts.chainStep, user: prompt, store: store)
                    outputs.append(text)
                    run.steps[i].output = text
                    run.steps[i].status = .done
                } catch {
                    return fail(i, error.localizedDescription)
                }
            case .image:
                run.steps[i].modelLabel = store.settings.imageEngine.displayName
                onUpdate(run)
                let tb = ToolBox(store: store)
                let (p, key, model) = tb.imageBackend()
                do {
                    let imagePrompt = await ImagePrompting.prepare(String(prompt.prefix(3800)), engine: store.settings.imageEngine, current: currentModel, store: store)
                    let r = try await ImageGenerator.generate(ImageRequest(prompt: imagePrompt), engine: store.settings.imageEngine, provider: p, apiKey: key, model: model)
                    let g = store.saveImage(r, prompt: prompt, provider: store.settings.imageEngine.displayName, style: nil, conversationID: conversationID)
                    images.append(g.id)
                    run.steps[i].imageID = g.id
                    run.steps[i].output = "Bild erzeugt."
                    run.steps[i].status = .done
                    outputs.append(prompt)
                } catch {
                    return fail(i, error.localizedDescription)
                }
            case .agent:
                guard let ref = modelFor(step, currentModel: currentModel) else {
                    return fail(i, "Kein Modell für „\(step.model.rawValue)“ eingerichtet.")
                }
                run.steps[i].modelLabel = store.displayName(ref) + " · Agent"
                onUpdate(run)
                let o = await AgentRunner(store: store).run(goal: prompt, model: ref, conversationID: conversationID ?? "chain",
                                                            attachments: [], maxRounds: store.settings.agentMaxSteps)
                if o.text.isEmpty, let e = o.error { return fail(i, e) }
                outputs.append(o.text)
                images += o.imageIDs
                files += o.fileIDs
                run.steps[i].output = o.text
                run.steps[i].fileID = o.fileIDs.last
                run.steps[i].status = .done
            case .file:
                run.steps[i].modelLabel = "Datei"
                onUpdate(run)
                let format = FileFormat.normalize(step.fileFormat ?? "md", name: step.title)
                do {
                    let f = try store.saveFile(name: step.title, format: format, content: prompt, conversationID: conversationID)
                    files.append(f.id)
                    run.steps[i].fileID = f.id
                    run.steps[i].output = "Datei erstellt: \(f.name)"
                    run.steps[i].status = .done
                    outputs.append(prompt)
                } catch {
                    return fail(i, error.localizedDescription)
                }
            case .svg:
                guard let ref = modelFor(step, currentModel: currentModel) else {
                    return fail(i, "Kein Modell für „\(step.model.rawValue)“ eingerichtet.")
                }
                run.steps[i].modelLabel = store.displayName(ref)
                onUpdate(run)
                do {
                    let text = try await Backends.complete(model: ref, system: Prompts.svgMaker, user: prompt, store: store, maxTokens: 4096)
                    guard SVGSanitizer.clean(text) != nil else { return fail(i, FileToolError.invalidSVG.localizedDescription) }
                    let f = try store.saveFile(name: step.title, format: "svg", content: text, conversationID: conversationID)
                    files.append(f.id)
                    run.steps[i].fileID = f.id
                    run.steps[i].output = "SVG-Grafik erstellt."
                    run.steps[i].status = .done
                    outputs.append(text)
                } catch {
                    return fail(i, error.localizedDescription)
                }
            }
            onUpdate(run)
        }
        let lastText: String
        switch chain.steps.last?.kind {
        case .image?, .svg?: lastText = ""
        case .file?: lastText = run.steps.last?.output ?? ""
        default: lastText = outputs.last ?? ""
        }
        return ChainOutcome(run: run, finalText: lastText, imageIDs: images, fileIDs: files)
    }
}
