import { lazy, Suspense, useEffect, useState } from "react";
import {
  fetchSections,
  prefetchInitialContent,
  prefetchTopicDetails,
} from "./api";
import { useSageChat } from "./chat";
import { BottomNav } from "./components/Chrome";
import { HomeScreen } from "./components/HomeScreen";
import { useSageStore } from "./store";
import type { AskContext, AskSource, Screen, Section } from "./types";
import "./App.css";

const AskScreen = lazy(() =>
  import("./components/AskScreen").then(({ AskScreen: component }) => ({
    default: component,
  })),
);
const ReaderScreen = lazy(() =>
  import("./components/ReaderScreen").then(({ ReaderScreen: component }) => ({
    default: component,
  })),
);
const SavedScreen = lazy(() =>
  import("./components/SavedScreen").then(({ SavedScreen: component }) => ({
    default: component,
  })),
);
const SectionScreen = lazy(() =>
  import("./components/SectionScreen").then(({ SectionScreen: component }) => ({
    default: component,
  })),
);

function App() {
  const {
    state,
    markDone,
    toggleSaved,
    remember,
    setSize,
    setTheme,
    isDone,
    isSaved,
  } = useSageStore();
  const chat = useSageChat();
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectionsError, setSectionsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [stack, setStack] = useState<Screen[]>([{ name: "home" }]);
  const [visitedTabs, setVisitedTabs] = useState<Set<"home" | "saved">>(
    () => new Set(["home"]),
  );

  useEffect(() => {
    const controller = new AbortController();
    let idleCallback: number | undefined;
    let timeout: number | undefined;

    fetchSections(controller.signal)
      .then((loaded) => {
        setSections(loaded);
        setLoading(false);

        const warmCollections = () => {
          prefetchInitialContent().catch(() => {
            // Best-effort; screens fall back to their normal loading states.
          });
        };
        if (typeof window.requestIdleCallback === "function") {
          idleCallback = window.requestIdleCallback(warmCollections, {
            timeout: 2_000,
          });
        } else {
          timeout = window.setTimeout(warmCollections, 1_000);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSectionsError(
          error instanceof Error
            ? error.message
            : "Could not reach the book service.",
        );
        setLoading(false);
      });

    return () => {
      controller.abort();
      if (
        idleCallback !== undefined &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(idleCallback);
      }
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [attempt]);

  // Opening the "continue reading" card should also be instant.
  useEffect(() => {
    if (state.last) prefetchTopicDetails([state.last]);
  }, [state.last]);

  // Saved topics should open without a loading state too.
  useEffect(() => {
    if (state.saved.length > 0) {
      prefetchTopicDetails(state.saved.map((topic) => topic.id));
    }
  }, [state.saved]);

  const screen = stack[stack.length - 1];
  const activeSection =
    screen.name === "section"
      ? sections.find((section) => section.id === screen.sectionId)
      : undefined;
  const homeActive = screen.name === "home";
  const savedActive = screen.name === "saved";

  function navigate(nextScreen: Screen) {
    setStack((current) => [...current, nextScreen]);
  }

  function replace(nextScreen: Screen) {
    setStack((current) => [...current.slice(0, -1), nextScreen]);
  }

  function goBack() {
    setStack((current) =>
      current.length > 1 ? current.slice(0, -1) : [{ name: "home" }],
    );
  }

  function selectTab(tab: "home" | "saved") {
    setVisitedTabs((current) =>
      current.has(tab) ? current : new Set(current).add(tab),
    );
    setStack([{ name: tab }]);
  }

  function retrySections() {
    setLoading(true);
    setSectionsError("");
    setAttempt((value) => value + 1);
  }

  function openSection(sectionId: number) {
    navigate({ name: "section", sectionId });
  }

  function openTopic(topicId: string) {
    navigate({ name: "reader", topicId });
  }

  function changeTopic(topicId: string) {
    replace({ name: "reader", topicId });
  }

  function openAsk(context?: AskContext) {
    navigate({ name: "ask", context });
  }

  function openSource(source: AskSource) {
    if (source.topicId) {
      navigate({ name: "reader", topicId: source.topicId });
      return;
    }
    if (source.sectionId) {
      navigate({ name: "section", sectionId: source.sectionId });
    }
  }

  return (
    <div className="app-frame">
      {visitedTabs.has("home") && (
        <div className="tab-screen" hidden={!homeActive}>
          <HomeScreen
            sections={sections}
            loading={loading}
            error={sectionsError}
            onRetry={retrySections}
            state={state}
            onOpenSection={openSection}
            onOpenTopic={openTopic}
            onAsk={openAsk}
          />
        </div>
      )}

      {visitedTabs.has("saved") && (
        <div className="tab-screen" hidden={!savedActive}>
          <Suspense
            fallback={
              <section className="screen route-loading" role="status">
                <span className="route-loading-spinner" aria-hidden="true" />
                <span>Opening...</span>
              </section>
            }
          >
            <SavedScreen
              saved={state.saved}
              sections={sections}
              onOpenTopic={openTopic}
              onExplore={() => selectTab("home")}
            />
          </Suspense>
        </div>
      )}

      {screen.name !== "home" && screen.name !== "saved" && (
        <Suspense
          fallback={
            <section className="screen route-loading" role="status">
              <span className="route-loading-spinner" aria-hidden="true" />
              <span>Opening...</span>
            </section>
          }
        >
          {screen.name === "section" &&
            (activeSection ? (
              <SectionScreen
                key={activeSection.id}
                section={activeSection}
                state={state}
                isDone={isDone}
                onBack={goBack}
                onAsk={openAsk}
                onOpenTopic={openTopic}
              />
            ) : (
              <section className="screen missing-screen">
                <p>That collection is not available.</p>
                <button type="button" className="text-button" onClick={goBack}>
                  Go back
                </button>
              </section>
            ))}

          {screen.name === "reader" && (
            <ReaderScreen
              key={screen.topicId}
              topicId={screen.topicId}
              sections={sections}
              onBack={goBack}
              onAsk={openAsk}
              onChangeTopic={changeTopic}
              isDone={isDone}
              markDone={markDone}
              isSaved={isSaved}
              toggleSaved={toggleSaved}
              remember={remember}
              size={state.size}
              theme={state.theme}
              setSize={setSize}
              setTheme={setTheme}
            />
          )}

          {screen.name === "ask" && (
            <AskScreen
              chat={chat}
              context={screen.context}
              sections={sections}
              onBack={goBack}
              onOpenSource={openSource}
            />
          )}
        </Suspense>
      )}

      {(homeActive || savedActive) && (
        <BottomNav
          active={screen.name}
          savedCount={state.saved.length}
          onHome={() => selectTab("home")}
          onSaved={() => selectTab("saved")}
          onAsk={() => openAsk()}
        />
      )}
    </div>
  );
}

export default App;
