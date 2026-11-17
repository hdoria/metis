import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { registerNotePdfPreparation } from "../utils/notePdfPreparation";
import {
	type TldrawBlockMutationEditor,
	type TldrawBlockProps,
	updateTldrawBlockPropsSafely,
} from "./tldrawBlockProps";

type WhiteboardComponent = typeof import("./TldrawWhiteboard").TldrawWhiteboard;

function useDeferredWhiteboard() {
	const elementRef = useRef<HTMLDivElement>(null);
	const [active, setActive] = useState(() => typeof IntersectionObserver === "undefined");
	const [Whiteboard, setWhiteboard] = useState<WhiteboardComponent | null>(null);
	const ready = useRef(false);
	const failure = useRef<Error | null>(null);
	const waiters = useRef(new Set<{ resolve: () => void; reject: (error: Error) => void }>());
	const fail = useCallback((error: Error) => {
		failure.current = error;
		ready.current = false;
		for (const waiter of waiters.current) waiter.reject(error);
		waiters.current.clear();
	}, []);
	const onReady = useCallback(() => {
		ready.current = true;
		failure.current = null;
		for (const waiter of waiters.current) waiter.resolve();
		waiters.current.clear();
	}, []);

	useEffect(() => {
		const element = elementRef.current;
		if (!element) return;
		// StrictMode replays effects without discarding the component instance.
		failure.current = null;
		const unregister = registerNotePdfPreparation(element, () => {
			if (failure.current) return Promise.reject(failure.current);
			if (ready.current) return Promise.resolve();
			setActive(true);
			return new Promise<void>((resolve, reject) => { waiters.current.add({ resolve, reject }); });
		});
		return () => {
			unregister();
			fail(new Error("Whiteboard unmounted before PDF preparation completed"));
		};
	}, [fail]);

	useEffect(() => {
		if (active || typeof IntersectionObserver === "undefined" || !elementRef.current) return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			setActive(true);
			observer.disconnect();
		}, { rootMargin: "600px 0px" });
		observer.observe(elementRef.current);
		return () => observer.disconnect();
	}, [active]);

	useEffect(() => {
		if (!active) return;
		let cancelled = false;
		import("./TldrawWhiteboard").then((module) => {
			if (!cancelled) setWhiteboard(() => module.TldrawWhiteboard);
		}).catch(() => {
			if (!cancelled) fail(new Error("Whiteboard could not load for PDF export"));
		});
		return () => { cancelled = true; };
	}, [active, fail]);

	return { elementRef, Whiteboard, onReady, onReadyError: fail };
}

function placeholderSize(value: string, fallback: number, minimum: number): string {
	const parsed = Number.parseInt(value, 10);
	return `${Math.max(minimum, Number.isFinite(parsed) && parsed > 0 ? parsed : fallback)}px`;
}

interface TldrawBlockViewProps {
	block: { id: string; props: TldrawBlockProps };
	editor: TldrawBlockMutationEditor;
}
export function TldrawBlockView(props: TldrawBlockViewProps) {
	return <TldrawBlockRuntime key={props.block.props.boardId} {...props} />;
}

function TldrawBlockRuntime(props: TldrawBlockViewProps) {
	const { elementRef, Whiteboard, onReady, onReadyError } = useDeferredWhiteboard();
	const placeholderStyle = {
		"--tldraw-whiteboard-height": placeholderSize(props.block.props.height, 520, 260),
		"--tldraw-whiteboard-width": props.block.props.width ? placeholderSize(props.block.props.width, 360, 360) : "100%",
	} as CSSProperties;
	return (
		<div ref={elementRef} style={{ width: "100%", minWidth: 0 }}>
			{Whiteboard ? <Whiteboard
				onReady={onReady}
				onReadyError={onReadyError}
				boardId={props.block.props.boardId}
				height={props.block.props.height}
				snapshot={props.block.props.snapshot}
				width={props.block.props.width}
				onSnapshotChange={(snapshot) => {
					updateTldrawBlockPropsSafely({
						blockId: props.block.id,
						editor: props.editor,
						nextProps: (currentProps) => ({
							...currentProps,
							snapshot,
						}),
					});
				}}
				onSizeChange={(size) => {
					updateTldrawBlockPropsSafely({
						blockId: props.block.id,
						editor: props.editor,
						nextProps: (currentProps) => ({
							...currentProps,
							height: size.height,
							width: size.width,
						}),
					});
				}}
			/> : <div className="tldraw-whiteboard tldraw-whiteboard--loading" style={placeholderStyle} />}
		</div>
	);
}
