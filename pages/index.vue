<script setup lang="ts">
import type { RecipeSummary } from '~/types/recipe'

const { data: recentRecipes } = await useAsyncData<RecipeSummary[]>(
    'recentRecipes',
    () => $fetch('/api/recipes', { params: { lang: 'en', limit: 6 } }),
    { default: () => [] }
)


useSeoMeta({
    title: 'Jesse\'s Leafy Feasts - Home',
    description: 'A celebration of fresh flavors, nourishing greens, and plant-based magic. Dive into seasonal recipes, kitchen tales, and leafy goodness served with love.',
})

</script>

<template>
    <div class="mx-auto flex w-full max-w-5xl flex-col items-center px-1 pt-6 sm:pt-10">
        <!-- Welcome Section -->
        <section class="sk-panel sk-wash sk-taped mb-14 w-full max-w-3xl text-center sm:p-10">
            <span class="sk-tape mb-5 inline-block">fresh out of the notebook</span>
            <h1 class="sk-display mb-5 text-5xl sm:text-6xl md:text-7xl">
                <span class="sk-underline">Jesse's Leafy Feasts</span>
            </h1>
            <p class="sk-caps mb-6">seasonal recipes &middot; kitchen tales &middot; leafy goodness</p>
            <p class="sk-prose mx-auto mb-7 max-w-xl text-base sm:text-lg">
                A celebration of fresh flavors, nourishing greens, and plant-based magic. Dive into seasonal recipes,
                kitchen tales, and leafy goodness served with love.
            </p>
            <div class="flex flex-wrap justify-center gap-3">
                <NuxtLink to="/recipes" class="sk-btn sk-btn-primary">
                    Browse the recipes
                </NuxtLink>
                <NuxtLink to="/about" class="sk-btn">
                    Learn More
                </NuxtLink>
            </div>
        </section>

        <!-- Recent Recipes Section -->
        <section class="w-full">
            <h2 class="sk-display mb-9 text-center text-4xl sm:text-5xl">
                <span class="sk-underline">Recent Recipes</span>
            </h2>
            <div class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
                <article v-for="recipe in recentRecipes" :key="recipe.path" class="sk-card">
                    <NuxtLink :to="`${recipe.path}`" class="block h-full">
                        <img v-if="recipe.image" :src="recipe.image" alt="Recipe image"
                            class="sk-frame h-48 w-full object-cover" />
                        <div class="p-5">
                            <h3 class="sk-display mb-2 text-3xl">{{ recipe.title }}</h3>
                            <p class="sk-prose text-sm">{{ recipe.description }}</p>
                        </div>
                    </NuxtLink>
                </article>
            </div>

            <div v-if="!recentRecipes.length" class="sk-empty">
                Nothing scribbled down yet &mdash; check back soon.
            </div>
        </section>
    </div>
</template>
