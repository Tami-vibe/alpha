<?php
defined('ABSPATH') || exit;
add_action('init', function () {
    $labels = json_decode(file_get_contents(get_theme_file_path('page-labels.json')), true);
    foreach (glob(get_theme_file_path('parts-data/page-*.html')) as $file) {
        $key = basename($file, '.html');
        $markup = str_replace('__AB_SITE__', trailingslashit(esc_url(get_theme_file_uri('site'))), file_get_contents($file));
        register_block_pattern('alphabeta-site/' . $key, [
            'title' => $labels[$key] ?? $key, 'content' => $markup, 'categories' => ['pages']
        ]);
    }
});
add_action('after_setup_theme', function () {
    add_theme_support('editor-styles');
    add_editor_style('style.css');
});
add_action('wp_enqueue_scripts', function () {
    wp_enqueue_style('alphabeta-site', get_stylesheet_uri(), [], '1.0');
    wp_enqueue_script('alphabeta-interactions', get_theme_file_uri('interactions.js'), [], '1.0', true);
});
add_shortcode('alphabeta_recipe', function ($atts) {
    $atts = shortcode_atts(['page'=>'home','section'=>''], $atts);
    $src = get_theme_file_uri('site/index.html') . '?ab-part=' . rawurlencode(sanitize_key($atts['section'])) . '#' . rawurlencode(sanitize_key($atts['page']));
    return '<iframe class="ab-recipe" title="' . esc_attr($atts['page']) . '" src="' . esc_url($src) . '"></iframe>';
});
