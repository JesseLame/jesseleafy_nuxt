<script setup lang="ts">
import { computed } from 'vue';
import type { CSSProperties } from 'vue';
import type { BoardItemWithIdea } from '~/types/board';
import { ideaHasVisualMedia } from '~/utils/boardIdeaImages';
import { getBoardIdeaVideoReference, parseBoardIdeaVideoReferenceUrl } from '~/utils/boardIdeaVideos';
import BoardIdeaImage from '~/components/boards/BoardIdeaImage.vue';

const props = defineProps<{
	boardItem: BoardItemWithIdea;
}>();

const emit = defineEmits<{
	edit: [];
}>();

const idea = computed(() => props.boardItem.idea);
const hasImage = computed(() => ideaHasVisualMedia(idea.value));
const videoReference = computed(() => getBoardIdeaVideoReference(idea.value?.metadata));
const hasVideoPreview = computed(() => Boolean(videoReference.value || parseBoardIdeaVideoReferenceUrl(idea.value?.reference_url)));
const mediaMode = computed(() => hasVideoPreview.value ? 'board-card' : 'card');
const mediaFrameStyle = computed<CSSProperties | undefined>(() => {
	if (!hasVideoPreview.value) {
		return undefined;
	}

	return {
		aspectRatio: String(videoReference.value?.aspectRatio ?? 16 / 9),
	};
});
const mediaImageClass = computed(() =>
	hasVideoPreview.value ? 'h-full w-full object-cover' : 'block h-auto w-full'
);
</script>

<template>
	<article
		class="image-board-pin image-board-card group cursor-pointer p-4 transition hover:-translate-y-1 hover:shadow-[0_24px_50px_rgba(68,41,28,0.14)]"
		@click="emit('edit')"
	>
		<div v-if="idea" class="space-y-4">
			<div class="relative overflow-hidden rounded-[1.45rem] border border-[color:var(--image-board-outline)] bg-white/75">
				<BoardIdeaImage
					v-if="hasImage"
					:idea="idea"
					:alt="idea.title"
					:allow-live-preview="true"
					:mode="mediaMode"
					:frame-style="mediaFrameStyle"
					wrapper-class="block w-full"
					:image-class="mediaImageClass"
				/>

				<div
					v-else
					class="flex min-h-[18rem] items-end bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.72),transparent_55%),linear-gradient(145deg,rgba(245,214,198,0.94),rgba(255,248,243,0.96))] p-4"
				>
					<p class="max-w-xs text-sm font-medium leading-6 text-[color:var(--image-board-ink)]">
						This pin does not have an image yet.
					</p>
				</div>

				<button
					type="button"
					class="image-board-button image-board-button-secondary absolute right-3 top-3 z-10 px-3 py-2 text-[0.72rem]"
					@click.stop="emit('edit')"
				>
					Edit pin
				</button>
			</div>

			<div>
				<div class="flex items-start justify-between gap-3">
					<h3 class="image-board-display text-[1.5rem] leading-none text-[color:var(--image-board-ink)]">
						{{ idea.title }}
					</h3>
					<span class="image-board-pill image-board-pill-compact shrink-0">
						Pin
					</span>
				</div>

				<p
					v-if="idea.description"
					class="mt-3 text-sm leading-6 text-[color:var(--image-board-muted)]"
				>
					{{ idea.description }}
				</p>

				<div class="mt-4 flex flex-wrap gap-2">
					<a
						v-if="idea.reference_url"
						:href="idea.reference_url"
						target="_blank"
						rel="noopener noreferrer"
						class="image-board-button image-board-button-secondary px-3 py-2 text-[0.72rem]"
						@click.stop
					>
						Open source
					</a>
					<span
						v-else
						class="image-board-pill image-board-pill-compact"
					>
						No source link
					</span>
				</div>

				<div v-if="idea.tags.length" class="mt-4 flex flex-wrap gap-2">
					<span
						v-for="tag in idea.tags.slice(0, 4)"
						:key="tag"
						class="image-board-pill image-board-pill-compact"
					>
						{{ tag }}
					</span>
				</div>
			</div>
		</div>

		<div v-else class="image-board-empty flex min-h-[18rem] items-center justify-center">
			<div>
				<p class="image-board-kicker">
					Missing pin
				</p>
				<p class="mt-3 text-sm leading-6">
					This board item does not have an idea attached yet.
				</p>
			</div>
		</div>
	</article>
</template>
