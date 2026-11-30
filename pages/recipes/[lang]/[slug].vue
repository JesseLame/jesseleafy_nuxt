<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MarkdownIt from 'markdown-it'
import type { RecipeLang } from '~/composables/useRecipeLanguage'
import type { RecipeDetail } from '~/types/recipe'
import RecipeInstructionStep from '~/components/recipes/RecipeInstructionStep.vue'
import {
    buildRecipePath,
    flattenIngredientSections,
    formatIngredientSectionTitle,
    isRecipeLang,
    parseRecipeIngredient,
} from '~/utils/recipe'

type RecipePageCopy = {
    languageLabel: string
    addToGroceries: string
    ingredients: string
    instructions: string
    comments: string
    yourName: string
    writeComment: string
    submitComment: string
    reply: string
    writeReply: string
    submitReply: string
    noComments: string
    recipeNotFound: string
    translationUnavailable: (targetLanguageLabel: string) => string
    fallbackSeoTitle: string
    fallbackSeoDescription: string
}

const copyByLanguage: Record<RecipeLang, RecipePageCopy> = {
    en: {
        languageLabel: 'Language',
        addToGroceries: 'Add to groceries list',
        ingredients: 'Ingredients',
        instructions: 'Instructions',
        comments: 'Comments',
        yourName: 'Your name',
        writeComment: 'Write a comment...',
        submitComment: 'Submit Comment',
        reply: 'Reply',
        writeReply: 'Write a reply...',
        submitReply: 'Submit Reply',
        noComments: 'No comments yet.',
        recipeNotFound: 'Recipe not found.',
        translationUnavailable: (targetLanguageLabel: string) => `This recipe is not available in ${targetLanguageLabel} yet.`,
        fallbackSeoTitle: 'Recipe',
        fallbackSeoDescription: "A delicious recipe from Jesse's Leafy Feasts."
    },
    nl: {
        languageLabel: 'Taal',
        addToGroceries: 'Toevoegen aan boodschappenlijst',
        ingredients: 'Ingredienten',
        instructions: 'Instructies',
        comments: 'Reacties',
        yourName: 'Je naam',
        writeComment: 'Schrijf een reactie...',
        submitComment: 'Plaats reactie',
        reply: 'Beantwoorden',
        writeReply: 'Schrijf een antwoord...',
        submitReply: 'Plaats antwoord',
        noComments: 'Nog geen reacties.',
        recipeNotFound: 'Recept niet gevonden.',
        translationUnavailable: (targetLanguageLabel: string) => `Dit recept is nog niet beschikbaar in ${targetLanguageLabel}.`,
        fallbackSeoTitle: 'Recept',
        fallbackSeoDescription: "Een heerlijk recept van Jesse's Leafy Feasts."
    }
}

const md = new MarkdownIt()
const route = useRoute()
const router = useRouter()
const { language, setLanguage, supportedLanguages } = useRecipeLanguage()

const slug = computed(() => String(route.params.slug || ''))
const routeLang = computed<RecipeLang | null>(() => {
    return isRecipeLang(route.params.lang) ? route.params.lang : null
})

const activeLanguage = computed<RecipeLang>(() => routeLang.value ?? 'en')
const copy = computed(() => copyByLanguage[activeLanguage.value])
const translationAvailabilityMessage = ref('')

watch(routeLang, (nextLanguage) => {
    if (nextLanguage && language.value !== nextLanguage) {
        setLanguage(nextLanguage)
    }
}, { immediate: true })

watch([routeLang, slug], () => {
    translationAvailabilityMessage.value = ''
})

const { comments, error, fetchComments, addComment } = useComments(slug.value)

const newText = ref('')
const newAuthor = ref('')
const replyTexts = ref<Record<number, string>>({})
const replyAuthors = ref<Record<number, string>>({})
const showReplyForm = ref<Record<number, boolean>>({})

const { data: recipe } = await useAsyncData<RecipeDetail | null>(
    () => `recipe-${routeLang.value ?? 'invalid'}-${slug.value}`,
    () => {
        if (!routeLang.value) {
            return null
        }

        return $fetch(`/api/recipes/${routeLang.value}/${slug.value}`)
    },
    {
        watch: [routeLang, slug],
        default: () => null,
    }
)

const ingredientsSplit = computed(() => {
    const sections = ingredientSections.value
    return !(sections.length === 1 && !sections[0]?.title)
})

const instructionSections = computed(() => recipe.value?.instructionSections ?? [])

const instructionsSplit = computed(() => {
    const sections = instructionSections.value
    return !(sections.length === 1 && !sections[0]?.title)
})

const descriptionLongHTML = computed(() => {
    const raw = recipe.value?.bodyMarkdown || ''

    if (!raw) {
        return ''
    }

    return md.render(raw.replace(/\\n/g, '\n'))
})

const ingredientSections = computed(() => {
    return (recipe.value?.ingredientSections ?? []).map((section) => ({
        title: section.title,
        items: section.items.map((item) => parseRecipeIngredient(item, activeLanguage.value))
    }))
})

const setIngredientsAsGroceries = () => {
    if (!recipe.value?.ingredientSections.length) {
        return
    }

    const groceries = flattenIngredientSections(recipe.value.ingredientSections).map((item) => ({
        name: item,
        checked: false
    }))

    localStorage.setItem('groceries', JSON.stringify(groceries))
    window.location.href = '/list'
}

const formatDate = (dateStr: string) => {
    const options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }

    return new Date(dateStr).toLocaleString(undefined, options)
}

const switchLanguage = async (targetLanguage: RecipeLang) => {
    translationAvailabilityMessage.value = ''

    if (!routeLang.value || targetLanguage === routeLang.value) {
        return
    }

    if (!recipe.value?.availableLanguages.includes(targetLanguage)) {
        const targetLanguageLabel = supportedLanguages.find((option) => option.code === targetLanguage)?.label ?? targetLanguage
        translationAvailabilityMessage.value = copy.value.translationUnavailable(targetLanguageLabel)
        return
    }

    setLanguage(targetLanguage)
    await router.push(buildRecipePath(targetLanguage, slug.value))
}

async function submitComment() {
    await addComment(newText.value, newAuthor.value)
    newText.value = ''
    newAuthor.value = ''
}

async function submitReply(parentId: number) {
    const text = replyTexts.value[parentId]
    const author = replyAuthors.value[parentId]

    if (!text || !author) {
        return
    }

    await addComment(text, author, parentId)
    replyTexts.value[parentId] = ''
    replyAuthors.value[parentId] = ''
}

function toggleReplyForm(commentId: number) {
    showReplyForm.value[commentId] = !showReplyForm.value[commentId]
}

onMounted(async () => {
    await fetchComments()
})

watchEffect(() => {
    useSeoMeta({
        title: recipe.value?.title || copy.value.fallbackSeoTitle,
        description: recipe.value?.description || copy.value.fallbackSeoDescription
    })
})
</script>

<template>
    <div v-if="recipe" class="mx-auto mb-16 mt-4 w-full max-w-3xl px-1 sm:mt-10">
        <article class="sk-panel sm:p-9">
            <div class="mb-5">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="sk-label">{{ copy.languageLabel }}:</span>
                    <button v-for="option in supportedLanguages" :key="option.code" class="sk-chip"
                        :class="{ 'sk-chip-active': activeLanguage === option.code }"
                        @click="switchLanguage(option.code)">
                        {{ option.label }}
                    </button>
                </div>
                <p v-if="translationAvailabilityMessage" class="sk-hand mt-2 text-sm"
                    style="color: var(--sk-berry)">
                    {{ translationAvailabilityMessage }}
                </p>
            </div>

            <figure v-if="recipe.image" class="sk-mat sk-taped mb-8">
                <img :src="recipe.image" :alt="recipe.title" class="sk-photo" />
            </figure>

            <h1 class="sk-display mb-4 text-4xl sm:text-6xl">
                <span class="sk-underline">{{ recipe.title }}</span>
            </h1>
            <p class="sk-prose mb-7 text-base sm:text-lg">{{ recipe.description }}</p>

            <div v-if="descriptionLongHTML" class="sk-prose sk-recipe-body mb-7" v-html="descriptionLongHTML"></div>

            <button @click="setIngredientsAsGroceries" class="sk-btn sk-btn-primary mb-9">
                {{ copy.addToGroceries }}
            </button>

            <section>
                <h2 class="sk-display mb-4 text-4xl">
                    <span class="sk-underline">{{ copy.ingredients }}</span>
                </h2>

                <ul v-if="!ingredientsSplit" class="sk-list space-y-1">
                    <li v-for="(item, index) in ingredientSections[0]?.items ?? []" :key="index">
                        <NuxtLink v-if="item.href" :to="item.href" class="sk-link">
                            {{ item.text }}
                        </NuxtLink>
                        <span v-else>{{ item.text }}</span>
                    </li>
                </ul>

                <div v-else class="space-y-5">
                    <div v-for="(section, index) in ingredientSections" :key="section.title ?? index">
                        <h3 class="sk-caps mb-2">
                            {{ formatIngredientSectionTitle(section.title) }}
                        </h3>
                        <ul class="sk-list space-y-1">
                            <li v-for="(item, itemIndex) in section.items" :key="itemIndex">
                                <NuxtLink v-if="item.href" :to="item.href" class="sk-link">
                                    {{ item.text }}
                                </NuxtLink>
                                <span v-else>{{ item.text }}</span>
                            </li>
                        </ul>
                    </div>
                </div>
            </section>

            <hr class="sk-divider my-9" />

            <section>
                <h2 class="sk-display mb-4 text-4xl">
                    <span class="sk-underline">{{ copy.instructions }}</span>
                </h2>

                <ol v-if="!instructionsSplit" class="sk-steps space-y-6">
                    <li v-for="(step, index) in instructionSections[0]?.steps ?? []" :key="`${activeLanguage}-${slug}-${index}`">
                        <RecipeInstructionStep :step="step" :ingredient-sections="recipe.ingredientSections"
                            :section-title="null" :language="activeLanguage" />
                    </li>
                </ol>

                <div v-else class="space-y-6">
                    <div v-for="(section, index) in instructionSections" :key="section.title ?? index">
                        <h3 class="sk-caps mb-3">
                            {{ formatIngredientSectionTitle(section.title) }}
                        </h3>
                        <ol class="sk-steps space-y-6">
                            <li v-for="(step, stepIndex) in section.steps" :key="`${activeLanguage}-${slug}-${index}-${stepIndex}`">
                                <RecipeInstructionStep :step="step" :ingredient-sections="recipe.ingredientSections"
                                    :section-title="section.title" :language="activeLanguage" />
                            </li>
                        </ol>
                    </div>
                </div>
            </section>

            <hr class="sk-divider my-9" />

            <section>
                <h2 class="sk-display mb-4 text-4xl">
                    <span class="sk-underline">{{ copy.comments }}</span>
                </h2>

                <div class="mb-7 space-y-2">
                    <input v-model="newAuthor" type="text" :placeholder="copy.yourName" class="sk-input" />
                    <textarea v-model="newText" :placeholder="copy.writeComment" class="sk-input" rows="3"></textarea>
                    <button @click="submitComment" class="sk-btn sk-btn-primary">
                        {{ copy.submitComment }}
                    </button>
                    <p v-if="error" class="sk-hand" style="color: var(--sk-berry)">{{ error }}</p>
                </div>

                <div v-if="comments.length" class="space-y-4">
                    <div v-for="comment in comments" :key="comment.id" class="sk-note">
                        <div class="sk-hand mb-1 flex flex-wrap items-center gap-2 text-sm"
                            style="color: var(--sk-ink-soft)">
                            <span class="sk-script text-lg" style="color: var(--sk-ink)">{{ comment.author_name }}</span>
                            <span aria-hidden="true">&bull;</span>
                            <span>{{ formatDate(comment.created_at) }}</span>
                        </div>
                        <p>{{ comment.text }}</p>

                        <div v-if="comment.replies && comment.replies.length" class="mt-3 ml-4 space-y-2">
                            <div v-for="reply in comment.replies" :key="reply.id" class="sk-note sk-note-reply">
                                <span class="sk-script text-lg" style="color: var(--sk-ink)">{{ reply.author_name }}:</span>
                                {{ reply.text }}
                            </div>
                        </div>

                        <button @click="toggleReplyForm(comment.id)" class="sk-btn sk-btn-sm sk-btn-ghost mt-3">
                            {{ copy.reply }}
                        </button>

                        <div v-if="showReplyForm[comment.id]" class="ml-4 mt-3 space-y-2">
                            <input v-model="replyAuthors[comment.id]" type="text" :placeholder="copy.yourName"
                                class="sk-input" />
                            <textarea v-model="replyTexts[comment.id]" :placeholder="copy.writeReply" class="sk-input"
                                rows="2"></textarea>
                            <button @click="submitReply(comment.id)" class="sk-btn sk-btn-sm sk-btn-primary">
                                {{ copy.submitReply }}
                            </button>
                        </div>
                    </div>
                </div>

                <div v-else class="sk-empty">{{ copy.noComments }}</div>
            </section>
        </article>
    </div>

    <div v-else class="sk-empty mx-auto mt-16 max-w-md">
        <p>{{ copy.recipeNotFound }}</p>
    </div>
</template>

<style scoped>
.sk-photo {
    display: block;
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
}

.sk-note {
    border: var(--sk-line) solid var(--sk-ink-faint);
    border-radius: var(--sk-radius-sm);
    background-color: rgba(255, 255, 255, 0.55);
    padding: 0.9rem 1rem;
    color: var(--sk-ink);
    box-shadow: var(--sk-shadow-sm);
}

.sk-note-reply {
    font-size: 0.95rem;
    box-shadow: none;
    background-color: rgba(255, 255, 255, 0.8);
}
</style>

<style>
.sk-recipe-body a,
li a {
    color: var(--sk-plum);
    text-decoration-line: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
}

.sk-recipe-body a:hover,
li a:hover {
    color: #6d2b4a;
}

.sk-recipe-body h2,
.sk-recipe-body h3 {
    font-family: var(--sk-display);
    color: var(--sk-ink);
}
</style>
