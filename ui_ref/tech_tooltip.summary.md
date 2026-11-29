# tech_tooltip.twui.xml

Arborescence des composants (indentation = imbrication), puis détail de chaque composant ayant des images, des états ou du texte.

```
root
  tech_tooltip
    dy_title
    tx_current_fx
    instruction_window
    description_window
    effects_list
    additional_info
    trait_header
    traits_list
      template_trait_title
    ability_tooltip_docker
    plague_tooltip_creator
```

## ability_tooltip_docker  (id=ability_tooltip_docker offset=0.00,104.00 priority=255)
- état **NewState** 1×1

## additional_info  (id=additional_info offset=0.00,103.00 priority=255)
- état **NewState** 340×22

## description_window  (id=description_window offset=0.00,76.00 priority=255)
- état **NewState** 340×26

## dy_title  (id=dy_title priority=255)
- état **NewState** 340×30

## effects_list  (id=effects_list offset=0.00,102.00 priority=12)
- état **NewState** 340×1

## instruction_window  (id=instruction_window offset=0.00,54.00 priority=255)
- état **NewState** 340×22

## plague_tooltip_creator  (id=plague_tooltip_creator offset=0.00,105.00 priority=255)
- état **NewState** 300×1

## root  (id=root)
- état **NewState** 1600×900 interactive=true
  - image `` width=1280 height=960 colour=#C0C0C0FF

## tech_tooltip  (id=tech_tooltip offset=386.00,99.00 priority=255)
- état **NewState** 340×110
  - image `ui/skins/default/tooltip_frame.png` width=340 height=110 margin=16.00,20.00,16.00,20.00 tile=true
  - image `ui/skins/default/tooltip_frame.png` width=340 height=110 margin=16.00,20.00,16.00,20.00 colour=#FFFFFF80 tile=true

## template_trait_title  (id=template_trait_title priority=255)
- état **NewState** 340×28

## traits_list  (id=traits_list offset=0.00,103.00 priority=255)
- état **NewState** 340×1

## trait_header  (id=trait_header offset=0.00,103.00 priority=255)
- état **follower** 340×30
- état **lord** 340×30

## tx_current_fx  (id=tx_current_FX offset=0.00,30.00 priority=255)
- état **NewState** 340×24

