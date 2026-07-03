<script setup lang="ts">
import { ref, watch } from 'vue';
import type { Board, BoardItemWithIdea } from '~/types/board';
import { sortImageBoardItemsNewestFirst } from '~/utils/imageBoards';
import ImageBoardBoardCard from '~/components/image-boards/ImageBoardBoardCard.vue';
import ImageBoardCreateModal from '~/components/image-boards/ImageBoardCreateModal.vue';

interface ImageBoardSummary {
	board: Board;
	boardItems: BoardItemWithIdea[];
}

useSeoMeta({
	title: "Image Boards - Jesse's Leafy Feasts",
	description: 'Pinterest-style image boards for visual references, notes, and source links.',
});

const route = useRoute();
const { isAuthenticated, isLoading } = useAuth();
const { listBoards, loadBoardSnapshot, createBoard, deleteBoard } = useBoards();

const boardSummaries = ref<ImageBoardSummary[]>([]);
const pageError = ref('');
const successMessage = ref('');
const loadingBoards = ref(false);
const deletingBoardId = ref<string | null>(null);
const isCreateModalOpen = ref(false);
const isSubmitting = ref(false);
const createError = ref('');

const newBoardTitle = ref('');
const newBoardDescription = ref('');

const loadBoards = async () => {
	loadingBoards.value = true;
	pageError.value = '';

	try {
		const boards = await listBoards();
		const summaries = await Promise.all(
			boards.map(async (board) => {
				try {
					const snapshot = await loadBoardSnapshot(board.id);

					return {
						board: snapshot.board ?? board,
						boardItems: sortImageBoardItemsNewestFirst(snapshot.boardItems),
					};
				} catch {
					return {
						board,
						boardItems: [],
					};
				}
			})
		);

		boardSummaries.value = summaries;
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to load your image boards right now.';
	} finally {
		loadingBoards.value = false;
	}
};

watch(
	[isLoading, isAuthenticated],
	async ([loading, authenticated]) => {
		if (loading) {
			return;
		}

		if (!authenticated) {
			await navigateTo('/login?redirect=%2Fimage-boards', { replace: true });
			return;
		}

		await loadBoards();
	},
	{ immediate: true }
);

watch(
	() => route.query.deleted,
	async (deletedQuery) => {
		const wasDeleted = Array.isArray(deletedQuery) ? deletedQuery.includes('1') : deletedQuery === '1';

		if (!wasDeleted) {
			return;
		}

		successMessage.value = 'Image board deleted.';

		const nextQuery = { ...route.query };
		delete nextQuery.deleted;

		await navigateTo({
			path: route.path,
			query: nextQuery,
		}, { replace: true });
	},
	{ immediate: true }
);

const openCreateBoardModal = () => {
	createError.value = '';
	isCreateModalOpen.value = true;
};

const closeCreateBoardModal = () => {
	if (isSubmitting.value) {
		return;
	}

	createError.value = '';
	isCreateModalOpen.value = false;
};

const handleCreateBoard = async () => {
	createError.value = '';

	if (!newBoardTitle.value.trim()) {
		createError.value = 'Give your image board a title before creating it.';
		return;
	}

	isSubmitting.value = true;

	try {
		const board = await createBoard({
			title: newBoardTitle.value,
			description: newBoardDescription.value,
		});

		newBoardTitle.value = '';
		newBoardDescription.value = '';
		isCreateModalOpen.value = false;

		await navigateTo(`/image-boards/${board.id}`);
	} catch (error) {
		createError.value = error instanceof Error ? error.message : 'Unable to create your image board right now.';
	} finally {
		isSubmitting.value = false;
	}
};

const handleDeleteBoard = async (board: Board) => {
	if (deletingBoardId.value) {
		return;
	}

	const confirmed = window.confirm(`Delete "${board.title}" permanently? This removes the board and its pins.`);

	if (!confirmed) {
		return;
	}

	pageError.value = '';
	successMessage.value = '';
	deletingBoardId.value = board.id;

	try {
		await deleteBoard(board.id);
		boardSummaries.value = boardSummaries.value.filter((entry) => entry.board.id !== board.id);
		successMessage.value = `"${board.title}" was deleted.`;
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to delete that board right now.';
	} finally {
		deletingBoardId.value = null;
	}
};
</script>

<template>
	<div class="image-board-studio image-board-studio-page mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6">
		<section class="image-board-panel overflow-hidden px-4 py-4 sm:px-5">
			<div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<div>
					<p class="image-board-kicker">
						Image boards
					</p>
					<h1 class="image-board-display mt-2 max-w-3xl text-2xl leading-tight text-[color:var(--image-board-ink)] sm:text-3xl">
						A Pinterest-style pin feed on top of the same board data.
					</h1>
					<p class="mt-2 max-w-3xl text-sm leading-6 text-[color:var(--image-board-muted)]">
						Keep the same boards, ideas, and storage behind the scenes, but browse them as visual reference walls with image-first cards, short notes, and source links.
					</p>
				</div>

				<div class="flex shrink-0 flex-wrap gap-2">
					<button
						type="button"
						class="image-board-button image-board-button-primary"
						:disabled="isLoading || loadingBoards || Boolean(deletingBoardId)"
						@click="openCreateBoardModal"
					>
						Create image board
					</button>

					<NuxtLink to="/boards" class="image-board-button image-board-button-secondary">
						Back to boards
					</NuxtLink>
				</div>
			</div>
		</section>

		<section class="image-board-panel px-6 py-6 sm:px-8 sm:py-8">
			<div class="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h2 class="image-board-display text-2xl leading-tight text-[color:var(--image-board-ink)]">
						Your image boards
					</h2>
					<p class="mt-2 text-sm text-[color:var(--image-board-muted)]">
						Open a board to add pins, edit the feed, or keep collecting references.
					</p>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="image-board-button image-board-button-secondary"
						:disabled="loadingBoards || Boolean(deletingBoardId)"
						@click="loadBoards"
					>
						Refresh
					</button>
				</div>
			</div>

			<p v-if="successMessage" class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
				{{ successMessage }}
			</p>

			<p v-if="pageError" class="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
				{{ pageError }}
			</p>

			<div v-if="isLoading || loadingBoards" class="mt-6">
				<div class="image-board-empty">
					Loading image boards...
				</div>
			</div>

			<div v-else-if="boardSummaries.length" class="mt-6 grid gap-5 xl:grid-cols-2 2xl:grid-cols-3">
				<ImageBoardBoardCard
					v-for="summary in boardSummaries"
					:key="summary.board.id"
					:board="summary.board"
					:board-items="summary.boardItems"
					:is-deleting-board="deletingBoardId === summary.board.id"
					@delete-board="handleDeleteBoard(summary.board)"
				/>
			</div>

			<div v-else class="mt-6">
				<div class="image-board-empty">
					<h3 class="image-board-display text-2xl leading-tight text-[color:var(--image-board-ink)]">
						No image boards yet
					</h3>
					<p class="mt-3 text-sm leading-6">
						Create your first board to start collecting image pins, notes, and source links.
					</p>
					<div class="mt-5">
						<button
							type="button"
							class="image-board-button image-board-button-primary"
							@click="openCreateBoardModal"
						>
							Create image board
						</button>
					</div>
				</div>
			</div>
		</section>

		<ImageBoardCreateModal
			v-model:board-title="newBoardTitle"
			v-model:board-description="newBoardDescription"
			:error-message="createError"
			:is-open="isCreateModalOpen"
			:is-submitting="isSubmitting"
			@close="closeCreateBoardModal"
			@submit="handleCreateBoard"
		/>
	</div>
</template>
