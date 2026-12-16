<?php
defined('ABSPATH') || exit;

if (defined('ALPHABETA_EDITOR_PREVIEW_LOADED')) return;
define('ALPHABETA_EDITOR_PREVIEW_LOADED',true);

// Runs only when a site administrator has enabled the optional editor integration.
add_action('load-post.php', static function () {
    $post_id=absint($_GET['post'] ?? 0);
    if (!$post_id || !current_user_can('edit_post',$post_id) || get_post_type($post_id)!=='page') return;
    if (!in_array(get_template(),['astra','generatepress','kadence','neve','oceanwp'],true)) return;
    $identity=get_post_meta($post_id,'_ab_seed',true);
    if (!is_string($identity) || !preg_match('/^(alphabeta-[0-9a-f]{12}):content:/D',$identity,$matches)) return;
    $slug=$matches[1];
    if (!get_option('ab_editor_'.$slug.'_'.get_stylesheet())) return;
    $relative='../'.$slug.'/content.css';
    $file=get_theme_file_path($relative);
    $expected=wp_get_theme($slug)->get_stylesheet_directory().'/content.css';
    if (!is_readable($file) || realpath($file)!==realpath($expected)) return;
    add_theme_support('editor-styles');
    add_editor_style($relative);
});

add_action('admin_menu',static function () {
    add_management_page('Import AlphaBeta pages','Import AlphaBeta pages','manage_options','ab-content-import',static function () {
        if (!current_user_can('manage_options')) wp_die('Administrator access required.');
        echo '<div class="wrap"><h1>Import AlphaBeta pages</h1>';
        $packages=[];
        foreach (wp_get_themes() as $slug=>$theme) {
            if ($slug!==get_stylesheet() && preg_match('/^alphabeta-[0-9a-f]{12}$/D',$slug) && is_readable($theme->get_stylesheet_directory().'/import-content.php')) $packages[$slug]=$theme;
        }
        $slug=sanitize_key(wp_unslash($_GET['package'] ?? ''));
        if (!isset($packages[$slug])) {
            if (!$packages) echo '<p>Install the exported theme ZIP and leave your current theme active.</p>';
            foreach ($packages as $key=>$theme) {
                $url=add_query_arg(['page'=>'ab-content-import','package'=>$key],admin_url('tools.php'));
                echo '<p><a href="'.esc_url($url).'">Preview '.esc_html($theme->get('Name').' · '.$key).'</a></p>';
            }
            echo '</div>';return;
        }
        require_once $packages[$slug]->get_stylesheet_directory().'/import-content.php';
        if (!function_exists('alphabeta_content_preview')) {echo '<p>Export this project again to enable the import preview.</p></div>';return;}
        $preview=alphabeta_content_preview($slug);
        if (is_wp_error($preview)) {echo '<p>'.esc_html($preview->get_error_message()).'</p></div>';return;}
        echo '<p>'.esc_html($preview['notice']).'</p><p>'.esc_html($preview['counts']).'</p>';
        $supported=alphabeta_supports_editor_preview();
        if ($_SERVER['REQUEST_METHOD']==='POST') {
            check_admin_referer('ab_import_content_'.$slug);
            $done=alphabeta_install_pages($slug,true,absint($_POST['form_id'] ?? 0),true);
            if (!is_wp_error($done)) {
                if ($supported) update_option('ab_editor_'.$slug.'_'.get_stylesheet(),($_POST['preview_styles'] ?? '')==='yes',false);
                echo '<div class="notice notice-success"><p>Drafts are ready under Pages.</p></div></div>';return;
            }
            echo '<div class="notice notice-error"><p>'.esc_html($done->get_error_message()).'</p></div>';
        }
        echo '<form method="post">';
        wp_nonce_field('ab_import_content_'.$slug);
        if ($supported) {
            echo '<fieldset><legend>'.esc_html($preview['question']).'</legend><label><input type="radio" name="preview_styles" value="yes" checked> Yes</label> <label><input type="radio" name="preview_styles" value="no"> No</label></fieldset>';
        } elseif (!wp_is_block_theme()) echo '<p>'.esc_html($preview['unsupported']).'</p>';
        echo '<p><label>Configured WPForms form ID <input name="form_id" type="number" min="0" step="1"></label></p>';
        submit_button('Confirm import as drafts');
        echo '</form></div>';
    });
});
