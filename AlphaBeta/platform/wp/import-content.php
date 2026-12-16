<?php
defined('ABSPATH') || exit;

function alphabeta_install_content_css($slug, $theme) {
    $directory=$theme->get_stylesheet_directory();
    if (!is_readable($directory.'/content.css')) throw new RuntimeException('Rebuild the export with content styling support before choosing kit-style.');
    $css=file_get_contents($directory.'/content.css');
    $config=json_decode(file_get_contents($directory.'/theme.json'),true);
    $tokens=$config['settings']['custom']['alphaBeta'] ?? [];
    if (!$css || !is_array($tokens) || stripos($css,'</style')!==false) throw new RuntimeException('Invalid exported styles.');
    $uri=esc_url_raw(trailingslashit($theme->get_stylesheet_directory_uri()));
    $marker='/* AlphaBeta content '.$slug.' */';
    $scoped=$marker."\n".str_replace("url('assets/","url('".$uri."assets/",$css);
    if (!wp_is_block_theme()) {
        $post=wp_get_custom_css_post();
        $existing=$post ? $post->post_content : '';
        if (strpos($existing,$marker)===false) {
            $result=wp_update_custom_css_post($existing."\n".$scoped,['preprocessed'=>$post ? $post->post_content_filtered : '']);
            if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
        }
    }
    if (wp_is_block_theme()) {
        $post_id=WP_Theme_JSON_Resolver::get_user_global_styles_post_id();
        if (!$post_id || !current_user_can('edit_post',$post_id)) throw new RuntimeException('The active theme must support editable Global Styles to import kit styling.');
        $raw=get_post_field('post_content',$post_id,'raw');
        $settings=json_decode($raw,true);
        if (!is_array($settings)) throw new RuntimeException('Unable to read the active theme Global Styles.');
        $existing=$settings['styles']['css'] ?? '';
        if (strpos($existing,$marker)===false) {
            $settings['styles']['css']=$existing."\n".$scoped;
            $result=wp_update_post(wp_slash(['ID'=>$post_id,'post_content'=>wp_json_encode($settings)]),true);
            if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
        }
    }
    $classes=['ab-studio'];
    if (isset($tokens['ab-composition'])) $classes[]='ab-premium';
    if (($tokens['ab-composition']??'')==='panorama') $classes[]='ab-panorama';
    if (($tokens['ab-composition']??'')==='editorial') $classes[]='ab-reading';
    if (($tokens['ab-website-theme']??'')==='dark') $classes[]='ab-site-dark';
    return implode(' ',$classes);
}

// An inactive theme cannot supply query filters for private child pages. The
// content-only import captures the selected service cards as editable core blocks.
function alphabeta_content_services($body,$seed) {
    if (strpos($body,'ab-service-query')===false) return $body;
    $children=array_filter($seed['Pages'],function($page){return ($page['Parent'] ?? '')==='services';});
    $group=function($tag,$class,$content) {
        return get_comment_delimited_block_content('core/group',['tagName'=>$tag,'className'=>$class],'<'.$tag.' class="wp-block-group '.esc_attr($class).'">'.$content.'</'.$tag.'>');
    };
    $render=function($block,$page) use (&$render,$seed) {
        $name=$block['blockName'];
        $attrs=$block['attrs'];
        $url='__AB_URL_'.(($page['Destination'] ?? '') ?: $page['Slug']).'__';
        $link=function($text) use ($url) {return '<a href="'.esc_attr($url).'">'.$text.'</a>';};
        if ($name==='core/post-title') return get_comment_delimited_block_content('core/heading',['level'=>3,'className'=>'wp-block-post-title'],'<h3 class="wp-block-heading wp-block-post-title">'.$link(esc_html($page['Title'])).'</h3>');
        if ($name==='core/post-excerpt') return get_comment_delimited_block_content('core/paragraph',['className'=>'wp-block-post-excerpt'],'<p class="wp-block-post-excerpt">'.esc_html($page['Excerpt']).'</p>');
        if ($name==='core/read-more') return get_comment_delimited_block_content('core/paragraph',['className'=>'ab-card-link'],'<p class="ab-card-link">'.$link(esc_html($attrs['content'] ?? 'Scopri')).'</p>');
        if ($name==='core/post-featured-image') {
            $file=$seed['Media'][$page['Image']] ?? '';
            return $file ? get_comment_delimited_block_content('core/image',['className'=>'wp-block-post-featured-image'],'<figure class="wp-block-image wp-block-post-featured-image"><img src="__AB_SITE__'.esc_attr($file).'" alt="'.esc_attr($page['Title']).'"/></figure>') : '';
        }
        foreach ($block['innerBlocks'] as $index=>$child) $block['innerBlocks'][$index]=parse_blocks($render($child,$page))[0];
        return serialize_block($block);
    };
    $expand=function($block) use (&$expand,$children,$render,$group) {
        if ($block['blockName']==='core/query' && ($block['attrs']['className'] ?? '')==='ab-service-query') {
            $cards='';
            foreach ($block['innerBlocks'] as $loop) if ($loop['blockName']==='core/post-template') foreach ($children as $page) {
                $copy='';
                foreach($loop['innerBlocks'] as $child) $copy.=$render($child,$page);
                $slug=sanitize_html_class($page['Slug']);
                $icon=sanitize_html_class($page['ServiceIcon'] ?? '');
                $cards.=$group('li','wp-block-post ab-'.$slug.($icon?' ab-glyph-'.$icon:''),$copy);
            }
            return parse_blocks($group('div','ab-service-query',$group('ul','wp-block-post-template',$cards)))[0];
        }
        foreach($block['innerBlocks'] as $index=>$child) $block['innerBlocks'][$index]=$expand($child);
        return $block;
    };
    return serialize_blocks(array_map($expand,parse_blocks($body)));
}

function alphabeta_install_pages($slug, $content_only, $form_id=0, $kit_style=false) {
    if (!current_user_can('manage_options') || !current_user_can('edit_theme_options') || !current_user_can('upload_files')) {
        return new WP_Error('permission', 'Administrator access is required.');
    }
    if ($content_only && !preg_match('/^alphabeta-[0-9a-f]{12}$/D', $slug)) return new WP_Error('package', 'Invalid AlphaBeta theme name.');
    $theme = wp_get_theme($slug);
    $directory = $content_only ? $theme->get_stylesheet_directory() : dirname(get_theme_file_path('seed.json'));
    if (!$theme->exists() || !is_readable($directory.'/seed.json')) return new WP_Error('package', 'Install the exported theme ZIP first.');
    $identity_prefix = $slug . ($content_only ? ':content' : '');
    $key = 'ab_seed_' . $identity_prefix;
    if (get_option($key)) return true;
    if (!add_option($key . '_lock', time(), '', false)) return new WP_Error('busy', 'Import is already running.');
    try {
        $seed = json_decode(file_get_contents($directory.'/seed.json'), true);
        if (($seed['Version'] ?? 0) !== 1) throw new RuntimeException('Unsupported site package.');
        if ($content_only) {
            $required = $seed['SharedBlocks'] ?? [];
            $inspect = function($blocks) use (&$inspect, &$required) {
                foreach ($blocks as $block) {
                    if ($block['blockName']) $required[] = $block['blockName'];
                    $inspect($block['innerBlocks']);
                }
            };
            foreach ($seed['Pages'] as $page) $inspect(parse_blocks($page['Body']));
            $registry = WP_Block_Type_Registry::get_instance();
            $managed_consent = in_array('alphabeta/consent',$required,true) && !$registry->is_registered('alphabeta/consent')
                && function_exists('cmplz_get_option') && get_option('cmplz_wizard_completed_once')
                && cmplz_get_option('enable_cookie_banner')==='yes';
            if ($managed_consent) {
                $required=array_diff($required,['alphabeta/consent']);
                $seed['SharedBlocks']=array_diff($seed['SharedBlocks'] ?? [],['alphabeta/consent']);
            }
            if (in_array('alphabeta/request',$required,true) && !$registry->is_registered('alphabeta/request') && $registry->is_registered('wpforms/form-selector')) {
                $form=get_post(absint($form_id));
                if (!$form_id || !$form || $form->post_type!=='wpforms' || $form->post_status!=='publish' || !function_exists('wpforms_current_user_can') || !wpforms_current_user_can('edit_form_single',$form->ID)) {
                    throw new RuntimeException('Pass the ID of a configured WPForms form that you can edit as the second argument after the theme name.');
                }
                $selector=get_comment_delimited_block_content('wpforms/form-selector',['formId'=>(string)$form->ID],null);
                foreach ($seed['Pages'] as &$page) $page['Body']=str_replace('<!-- wp:alphabeta/request /-->',$selector,$page['Body']);
                unset($page);
                $required=array_diff($required,['alphabeta/request']);
            }
            $missing = array_filter(array_unique($required), function($name) use ($registry) {return !$registry->is_registered($name);});
            if ($missing) throw new RuntimeException('This site needs these blocks before importing: '.implode(', ', $missing));
        }
        $content_class='';
        if ($content_only && $kit_style) {
            if (!current_user_can('edit_css')) throw new RuntimeException('Kit styling requires permission to edit CSS.');
            $content_class=alphabeta_install_content_css($slug,$theme);
        }
        $ids = $replace = $media = [];
        foreach ($seed['Pages'] as $order => $p) {
            $identity = $identity_prefix . ':' . $p['Slug'];
            $existing = get_posts(['post_type'=>'page','post_status'=>'any','meta_key'=>'_ab_seed','meta_value'=>$identity,'fields'=>'ids','numberposts'=>1]);
            $id = $existing[0] ?? wp_insert_post(wp_slash(['post_type'=>'page','post_status'=>'draft','post_name'=>$p['Slug'],'post_title'=>$p['Title'],'post_excerpt'=>$p['Excerpt'],'menu_order'=>$order,'post_parent'=>$ids[$p['Parent']] ?? 0,'meta_input'=>['_ab_seed'=>$identity]]), true);
            if (is_wp_error($id)) throw new RuntimeException($id->get_error_message());
            $ids[$p['Slug']] = (int)$id;
            $replace['"__AB_PAGE_ID_'.$p['Slug'].'__"'] = (string)(int)$id;
            $replace['__AB_URL_'.$p['Slug'].'__'] = esc_url(add_query_arg('page_id',$id,home_url('/')));
        }
        require_once ABSPATH.'wp-admin/includes/image.php';
        require_once ABSPATH.'wp-admin/includes/media.php';
        foreach ($seed['Media'] as $asset => $path) {
            $ref = $identity_prefix.':'.$asset;
            $found = get_posts(['post_type'=>'attachment','post_status'=>'inherit','meta_key'=>'_ab_asset','meta_value'=>$ref,'fields'=>'ids','numberposts'=>1]);
            $attachment = $found[0] ?? 0;
            if (!$attachment) {
                $file = realpath($directory.'/'.$path);
                if (!$file || strpos($file,realpath($directory).DIRECTORY_SEPARATOR)!==0) throw new RuntimeException('Invalid theme media path.');
                $mime=wp_get_image_mime($file);
                if (!$mime && preg_match('~^uploads/[a-z0-9-]+\.(mp4|webm)$~D',$path,$match)) {
                    $header=file_get_contents($file,false,null,0,128);
                    if ($match[1]==='mp4' && substr($header,4,4)==='ftyp') $mime='video/mp4';
                    if ($match[1]==='webm' && substr($header,0,4)===hex2bin('1a45dfa3') && strpos($header,'webm')!==false) $mime='video/webm';
                }
                if (!in_array($mime,['image/jpeg','image/png','video/mp4','video/webm'],true)) throw new RuntimeException('Invalid theme media.');
                $upload = wp_upload_bits(basename($file), null, file_get_contents($file));
                if ($upload['error']) throw new RuntimeException('Media import failed.');
                $attachment = wp_insert_attachment(['post_title'=>sanitize_text_field($asset),'post_mime_type'=>$mime,'post_status'=>'inherit','meta_input'=>['_ab_asset'=>$ref]],$upload['file'],0,true);
                if (is_wp_error($attachment)) throw new RuntimeException('Attachment creation failed.');
                wp_update_attachment_metadata($attachment,wp_generate_attachment_metadata($attachment,$upload['file']));
            }
            $media[$asset] = (int)$attachment;
            $source = '__AB_SITE__'.$path;
            $replace['<!-- wp:image -->'."\n".'<figure class="wp-block-image"><img src="'.$source.'"'] =
                '<!-- wp:image {"id":'.(int)$attachment.'} -->'."\n".'<figure class="wp-block-image"><img class="wp-image-'.(int)$attachment.'" src="'.esc_url(wp_get_attachment_url($attachment)).'"';
            $replace['__AB_SITE__'.$path] = esc_url(wp_get_attachment_url($attachment));
        }
        if (!$content_only && !empty($media[$seed['Favicon'] ?? '']) && !get_option('site_icon')) update_option('site_icon',(int)$media[$seed['Favicon']]);
        $replace['__AB_SITE__'] = esc_url(trailingslashit($theme->get_stylesheet_directory_uri()));
        $replace['"parents":[987654321]'] = '"parents":['.($ids['services'] ?? 0).']';
        foreach ($seed['Pages'] as $p) {
            $id = $ids[$p['Slug']];
            if (get_post_status($id)==='publish' || ($content_only && get_post_field('post_content',$id,'raw')!=='')) continue;
            if (function_exists('ab_service_icons') && isset(ab_service_icons()[$p['ServiceIcon'] ?? ''])) update_post_meta($id,'_ab_service_icon',$p['ServiceIcon']);
            if (!empty($p['Symbol'])) update_post_meta($id,'_ab_symbol',sanitize_key($p['Symbol']));
            if (!empty($p['Destination']) && isset($ids[$p['Destination']])) update_post_meta($id,'_ab_destination',$ids[$p['Destination']]);
            if (!empty($media[$p['Image']])) set_post_thumbnail($id,$media[$p['Image']]);
            $body = $content_only ? alphabeta_content_services($p['Body'],$seed) : $p['Body'];
            if ($content_only) foreach ($seed['SharedBlocks'] ?? [] as $block) $body .= '<!-- wp:'.$block.' /-->';
            if ($content_class) {
                $markup='<div class="wp-block-group alignfull '.esc_attr($content_class).'">'.$body.'</div>';
                $inner=get_comment_delimited_block_content('core/group',['align'=>'full','className'=>$content_class],$markup);
                $scope='ab-content-'.$slug;
                $body=get_comment_delimited_block_content('core/group',['align'=>'full','className'=>$scope],'<div class="wp-block-group alignfull '.$scope.'">'.$inner.'</div>');
            }
            $result = wp_update_post(wp_slash(['ID'=>$id,'post_content'=>strtr($body,$replace),'post_status'=>!$content_only && empty($p['Draft'])?'publish':'draft']),true);
            if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
        }
        if ($content_only) {
            update_option($key,true,false);
            return true;
        }
        foreach (['header','footer'] as $slug) {
            $source=$seed[ucfirst($slug)] ?? '';
            if (!$source || ($slug==='footer' && empty($seed['BusinessName'])))continue;
            $part = get_block_template(get_stylesheet().'//'.$slug,'wp_template_part');
            if (!$part || $part->source!=='custom') {
                $part_id=wp_insert_post(wp_slash(['post_type'=>'wp_template_part','post_status'=>'publish','post_name'=>$slug,'post_title'=>ucfirst($slug),'post_content'=>strtr($source,$replace)]),true);
                if (is_wp_error($part_id)) throw new RuntimeException('Template part creation failed.');
                wp_set_object_terms($part_id,get_stylesheet(),'wp_theme');
            }
        }
        if (!empty($seed['BusinessName'])) update_option('ab_title_'.get_stylesheet(),['business'=>sanitize_text_field($seed['BusinessName']),'original'=>get_option('blogname')]);
        update_option('page_on_front',$ids['home']);update_option('show_on_front','page');
        update_option($key,true,false);
        return true;
    } catch (Throwable $error) {return new WP_Error('import',$error->getMessage());}
    finally { delete_option($key.'_lock'); }
}
function alphabeta_content_preview($slug) {
    if (!preg_match('/^alphabeta-[0-9a-f]{12}$/D',$slug) || $slug===get_stylesheet()) return new WP_Error('package','Install the exported package as an inactive theme first.');
    $package=wp_get_theme($slug);
    $file=$package->get_stylesheet_directory().'/seed.json';
    $seed=$package->exists() && is_readable($file) ? json_decode(file_get_contents($file),true) : null;
    if (($seed['Version'] ?? 0)!==1 || empty($seed['Pages']) || !is_array($seed['Media'] ?? null)) return new WP_Error('package','Unable to preview this package.');
    return [
        'notice'=>"On your live site, this page will use YOUR site's header and footer. Your Builder-designed content sits in the middle.",
        'counts'=>sprintf('%s · %d draft pages · %d media assets',wp_get_theme()->get('Name'),count($seed['Pages']),count($seed['Media'])),
        'question'=>"Load your theme's styles into the Gutenberg editor so what you edit matches your live page? Yes / No.",
        'unsupported'=>'Your theme is not in the supported list. Live page will render correctly, but Gutenberg editor preview may look plain.'
    ];
}

function alphabeta_supports_editor_preview() {
    return !wp_is_block_theme() && in_array(get_template(),['generatepress','oceanwp','astra','kadence','neve'],true);
}

function alphabeta_editor_prompt($question,$choice='') {
    WP_CLI::log($question);
    if ($choice==='') {
        WP_CLI::line('Press Enter for Yes, or type No.');
        $reply=fgets(STDIN);
        if ($reply===false) WP_CLI::error('An interactive terminal or an explicit yes/no choice is required.');
        $choice=trim($reply);
    }
    $choice=strtolower($choice);
    if (!in_array($choice,['','y','yes','n','no'],true)) WP_CLI::error('Choose Yes or No.');
    return !in_array($choice,['n','no'],true);
}

// WP-CLI exposes trailing positional arguments to eval-file as $args.
if (defined('WP_CLI') && WP_CLI && isset($args[0])) {
    $slug=$args[0];
    $preview=alphabeta_content_preview($slug);
    if (is_wp_error($preview)) WP_CLI::error($preview->get_error_message());
    $mode=$args[2] ?? 'kit-style';
    if (!in_array($mode,['kit-style','host-style','preview'],true)) WP_CLI::error('Choose kit-style, host-style or preview.');
    WP_CLI::log($preview['notice']);
    WP_CLI::log($preview['counts']);
    $supported=alphabeta_supports_editor_preview();
    if (!$supported && !wp_is_block_theme()) WP_CLI::log($preview['unsupported']);
    if ($mode==='preview') return;
    $editor=$mode==='kit-style' && $supported && alphabeta_editor_prompt($preview['question'],$args[3] ?? '');
    if ($editor && !defined('ALPHABETA_EDITOR_PREVIEW_LOADED')) WP_CLI::warning('The editor stylesheet hook is not loaded. The page will use your host editor until the site administrator enables the integration.');
    WP_CLI::confirm('Import these pages as drafts using '.$mode.'?');
    $result = alphabeta_install_pages($slug, true, absint($args[1] ?? 0), $mode==='kit-style');
    if (is_wp_error($result)) WP_CLI::error($result->get_error_message());
    if ($supported) update_option('ab_editor_'.$slug.'_'.get_stylesheet(),$editor,false);
    WP_CLI::success('Imported AlphaBeta pages are available under Pages as drafts.');
}
