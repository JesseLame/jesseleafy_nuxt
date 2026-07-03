<script setup lang="ts">
import { computed } from 'vue';
import type { Board, BoardItemWithIdea } from '~/types/board';
import { ideaHasVisualMedia } from '~/utils/boardIdeaImages';
import { getImageBoardPinCount, getImageBoardPreviewItems } from '~/utils/imageBoards';
import BoardIdeaImage from '~/components/boards/BoardIdeaImage.vue';

const props = defineProps<{
	board: Board;
	boardItems: BoardItemWithIdea[];
	isDeletingBoard?: boolean;
}>();

const emit = defineEmits<{
	'delete-board': [];
}>();

const previewItems = computed(() => getImageBoardPreviewItems(props.boardItems, 3));
const previewItemsHaveImages = computed(() => previewItems.value.some((item) => ideaHasVisualMedia(item.idea)));
const pinCount = computed(() => getImageBoardPinCount(props.boardItems));
</script>

<template>
	<article class="image-board-card group flex h-full flex-col p-3 sm:p-4">
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<p class="image-board-kicker">
					Image board
				</p>
				<h3 class="image-board-display mt-1 text-xl leading-tight text-[color:var(--image-board-ink)]">
					{{ board.title }}
				</h3>
				<p class="mt-2 line-clamp-2 text-xs leading-5 text-[color:var(--image-board-muted)]">
					{{ board.description || 'A visual pin feed for references, notes, and source links.' }}
				</p>
			</div>

			<span class="image-board-pill image-board-pill-compact shrink-0">
				{{ pinCount }} pins
			</span>
		</div>

		<div class="mt-3">
			<div v-if="previewItemsHaveImages" class="grid grid-cols-3 gap-1.5">
				<div
					v-for="(boardItem, index) in previewItems"
					:key="boardItem.id"
					class="aspect-[4/3] overflow-hidden rounded-[0.85rem] border border-[color:var(--image-board-outline)] bg-white/70 shadow-sm"
				>
					<BoardIdeaImage
						v-if="boardItem.idea"
						:idea="boardItem.idea"
						:alt="boardItem.idea.title"
						:allow-live-preview="true"
						mode="card"
						wrapper-class="h-full w-full"
						image-class="h-full w-full object-cover"
					/>
				</div>
			</div>

			<div
				v-else
				class="image-board-empty flex min-h-24 items-center justify-center px-4 py-5"
			>
				<div>
					<p class="image-board-kicker">
						Empty board
					</p>
					<p class="mt-2 text-xs leading-5">
						Add a few image pins to turn this board into a collage.
					</p>
				</div>
			</div>
		</div>

		<div class="mt-3 flex flex-wrap items-center justify-end gap-2">
			<NuxtLink
				:to="`/image-boards/${board.id}`"
				class="image-board-button image-board-button-primary px-3 py-2 text-xs"
			>
				Open board
			</NuxtLink>

			<button
				type="button"
				class="image-board-button image-board-button-danger px-3 py-2 text-xs"
				:disabled="isDeletingBoard"
				@click.stop="emit('delete-board')"
			>
				{{ isDeletingBoard ? 'Deleting...' : 'Delete' }}
			</button>
		</div>
	</article>
</template>
