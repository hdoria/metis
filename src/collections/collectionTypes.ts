import type {
	FilterGroup,
	SidebarSelection,
	VaultEntry,
	ViewFile,
} from "../types";

export const COLLECTION_PRESENTATION_LIST = "list";
export const COLLECTION_PRESENTATION_KANBAN = "kanban";
export const COLLECTION_PRESENTATION_CALENDAR = "calendar";
export const COLLECTION_PRESENTATION_GRAPH = "graph";

export type CollectionPresentationType =
	| typeof COLLECTION_PRESENTATION_LIST
	| typeof COLLECTION_PRESENTATION_KANBAN
	| typeof COLLECTION_PRESENTATION_CALENDAR
	| typeof COLLECTION_PRESENTATION_GRAPH;

export type CalendarViewMode = "month" | "week" | "quarter" | "year";

/** Command-palette event that switches the current list to the layout named in `detail`. */
export const SET_COLLECTION_LAYOUT_EVENT = "metis:set-collection-layout";

export interface ListCollectionPresentationConfig {
	type: typeof COLLECTION_PRESENTATION_LIST;
	sort: string | null;
	properties: string[];
}

export interface KanbanCollectionPresentationConfig {
	type: typeof COLLECTION_PRESENTATION_KANBAN;
	groupBy: string | null;
	properties: string[];
	showProperties?: boolean;
	columnOrder: string[];
	/** Column values shown as a narrow vertical strip. */
	collapsedColumns: string[];
	/** Column values left off the board; listed under "Hidden columns". */
	hiddenColumns: string[];
}

/** The calendar-only settings a list keeps, even while it shows another layout. */
export interface CalendarSettings {
	/** Property that places a note on a day; null picks the best date property the list has. */
	dateProperty: string | null;
	/** Optional property that ends a multi-day range. */
	endDateProperty: string | null;
	view: CalendarViewMode;
	showWeekends: boolean;
	showIcons: boolean;
}

export interface CalendarCollectionPresentationConfig extends CalendarSettings {
	type: typeof COLLECTION_PRESENTATION_CALENDAR;
	properties: string[];
	showProperties?: boolean;
}

/**
 * "links" draws every link as it is; "map" groups notes into communities (a Métis-only departure, ADR 0014);
 * "timeline" lays the dated notes out over time, in a lane per topic.
 */
export type GraphMode = "links" | "map" | "timeline";

/** The graph legend filters a list keeps, even while it shows another layout. */
export interface GraphSettings {
	mode: GraphMode;
	showWikiLinks: boolean;
	/** Relationship keys whose edges are left off the graph. */
	hiddenRelationships: string[];
	/** Note types left off the graph; an empty string stands for notes without a type. */
	hiddenTypes: string[];
	/** Notes without a visible edge. */
	showOrphans: boolean;
	/** Notes named after a date (journal, weekly and session notes). */
	showDatedNotes: boolean;
	showLabels: boolean;
	/** Live filter: only notes matching this query stay on the graph. */
	search: string;
	/** Query → color rules; the first matching group colors a note, type colors otherwise. */
	colorGroups: GraphColorGroup[];
	/** Names the owner gave to Map groups, matched to a group by its best-connected notes. */
	groupNames: GraphGroupName[];
	/** Zoom (as a power of two around the default) below which labels fade out. */
	textFadeThreshold: number;
	nodeSizeScale: number;
	linkThickness: number;
	showArrows: boolean;
	centerForce: number;
	repelForce: number;
	linkForce: number;
	linkDistance: number;
}

/** A Map group the owner renamed; `members` are its best-connected note ids when it was renamed. */
export interface GraphGroupName {
	members: string[];
	name: string;
}

/** A graph color group: notes matching `query` take the accent color `color` (a palette key). */
export interface GraphColorGroup {
	id: string;
	query: string;
	color: string;
}

export interface GraphCollectionPresentationConfig extends GraphSettings {
	type: typeof COLLECTION_PRESENTATION_GRAPH;
}

export type CollectionPresentationConfig =
	| ListCollectionPresentationConfig
	| KanbanCollectionPresentationConfig
	| CalendarCollectionPresentationConfig
	| GraphCollectionPresentationConfig;

export type CollectionOrigin =
	| "builtin"
	| "type"
	| "folder"
	| "saved-view"
	| "neighborhood";

export interface CollectionDefinition {
	id: string;
	label: string;
	origin: CollectionOrigin;
	selection: SidebarSelection;
	presentation: CollectionPresentationConfig;
	filter?: FilterGroup;
	entry?: VaultEntry;
	view?: ViewFile;
}
