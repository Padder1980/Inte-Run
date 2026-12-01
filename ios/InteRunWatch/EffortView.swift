import SwiftUI

/// "How hard did that feel?" on the wrist, straight after the run.
///
/// Apple asks this too, and the answer goes into Health and stops there. Here it is one half of the
/// adaptive-flags signal: an effort consistently outside what the session intended, for two or more
/// sessions running, is what makes InteRun offer to change the plan. Asked on the wrist because
/// asking twenty minutes later, on a phone, gets you a guess.
struct EffortView: View {
    @ObservedObject var workout: WorkoutManager
    var onDone: () -> Void

    /// Borg-style descriptors, matched to the 1–10 scale the plan prescribes against.
    private static let labels = [
        "", "Extremely easy", "Very easy", "Easy", "Comfortable", "Moderate",
        "Somewhat hard", "Hard", "Very hard", "Extremely hard", "Maximal",
    ]

    @State private var value: Int = 4

    /// ⚠️ The crown only turns what has FOCUS. The number was focusable but nothing ever focused it,
    /// so the ScrollView around it took the crown and scrolled the screen up and down instead of
    /// changing the rating — the owner, on his Ultra after a run, 2026-12-01. Focus now starts on the
    /// number (`defaultFocus` plus `onAppear`, because a screen swapped in by a `switch` can miss the
    /// first), and the − / + buttons beside it still work for anyone who taps instead.
    @FocusState private var numberFocused: Bool

    private var intended: String? {
        guard let lo = workout.plan?.rpeMin, let hi = workout.plan?.rpeMax else { return nil }
        return lo == hi ? "\(lo)" : "\(lo)–\(hi)"
    }

    private var againstPlan: String? {
        guard let lo = workout.plan?.rpeMin, let hi = workout.plan?.rpeMax else { return nil }
        if value > hi { return "Harder than planned" }
        if value < lo { return "Easier than planned" }
        return "As planned"
    }

    var body: some View {
        ZStack {
            Brand.backdrop
            content
        }
    }

    private var content: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("How hard did that feel?")
                    .font(.system(size: 12))
                    .foregroundStyle(Brand.inkSoft)
                    .multilineTextAlignment(.center)

                HStack(spacing: 6) {
                    stepButton(-1)
                    // Coloured by the app's own effort scale, so the number carries meaning before
                    // you have read the word underneath it.
                    Text("\(value)")
                        .font(.system(size: 44, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Brand.effort(value))
                        .contentTransition(.numericText())
                        .animation(.snappy(duration: 0.2), value: value)
                        .frame(minWidth: 62)
                        // The crown is the natural way to pick a number on a watch — no tiny targets.
                        .focusable()
                        .focused($numberFocused)
                        .digitalCrownRotation(
                            Binding(get: { Double(value) }, set: { value = min(10, max(1, Int($0.rounded()))) }),
                            from: 1, through: 10, by: 1, sensitivity: .low,
                            isContinuous: false, isHapticFeedbackEnabled: true)
                        .accessibilityLabel("Effort")
                        .accessibilityValue("\(value) out of 10, \(Self.labels[value])")
                        .accessibilityAdjustableAction { direction in
                            switch direction {
                            case .increment: value = min(10, value + 1)
                            case .decrement: value = max(1, value - 1)
                            @unknown default: break
                            }
                        }
                    stepButton(1)
                }

                Text(Self.labels[value])
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Brand.ink)
                    .multilineTextAlignment(.center)

                if let intended {
                    Text("Planned: \(intended)")
                        .font(.system(size: 11)).foregroundStyle(Brand.inkFaint)
                }
                if let againstPlan {
                    Text(againstPlan)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(againstPlan == "As planned" ? Brand.accent : Brand.ease)
                }

                Button {
                    workout.reportedRpe = value
                    workout.sendHome()
                    onDone()
                } label: {
                    Text("Save")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(Brand.accentInk)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(
                            Capsule().fill(LinearGradient(colors: [Brand.mark, Brand.markDeep],
                                                          startPoint: .topLeading, endPoint: .bottomTrailing))
                        )
                }
                .buttonStyle(.plain)
                .padding(.top, 6)

                Button("Skip") {
                    workout.sendHome()
                    onDone()
                }
                .font(.system(size: 11))
                .foregroundStyle(Brand.inkFaint)
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 2)
        }
        .navigationBarBackButtonHidden(true)
        .defaultFocus($numberFocused, true)
        .onAppear {
            // Start on the middle of the intended band, so agreeing with the plan is one tap.
            if let lo = workout.plan?.rpeMin, let hi = workout.plan?.rpeMax { value = (lo + hi) / 2 }
            numberFocused = true
        }
    }

    /// − or + beside the number: one step per tap, for a runner who taps rather than turns.
    /// Handing focus back to the number afterwards keeps the crown on the rating.
    private func stepButton(_ delta: Int) -> some View {
        let next = min(10, max(1, value + delta))
        return Button {
            value = next
            numberFocused = true
        } label: {
            Image(systemName: delta < 0 ? "minus" : "plus")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(next == value ? Brand.inkFaint : Brand.ink)
                .frame(width: 30, height: 30)
                .background(Circle().fill(Brand.surface2))
                .contentShape(Circle().inset(by: -6))
        }
        .buttonStyle(.plain)
        .disabled(next == value)
        .accessibilityLabel(delta < 0 ? "Easier" : "Harder")
    }
}
